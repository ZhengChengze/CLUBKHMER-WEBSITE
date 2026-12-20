import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  readJsonFile,
  readRawDataFile,
  writeJsonFileAtomic,
  writeRawDataFileAtomic,
} from './server/storage';
import {
  checkRateLimit,
  clearRateLimit,
  createSession,
  extractBearerToken,
  getSessionAdminId,
  hashPassword,
  revokeAdminSessions,
  revokeSession,
  toPublicAdmin,
  verifyPassword,
} from './server/auth';
import {
  KHR_PER_USD,
  calculateOrderTotals,
  canRemoveOrDeactivateAdmin,
  generateOrderId,
  validateAdminRole,
  validateAdminUsername,
  validateGameModeInput,
  validateNewsInput,
  validateOrderInput,
  validatePasswordStrength,
  validatePlayerUsernameForType,
  validateStoreCatalog,
} from './server/logic';
import {
  clearServerPingCache,
  isValidServerAddress,
  queryMinecraftServerRealtime,
  verifyMojangPremiumAccount,
} from './server/minecraft';
import type {
  AccountType,
  AdminRole,
  GameMode,
  NewsArticle,
  OrderStatus,
  PaymentConfig,
  ServerRecord,
  StoreOrder,
  StoredAdmin,
} from './server/types';

interface AuthedRequest extends Request {
  admin?: StoredAdmin;
  token?: string;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getPaymentConfig(): PaymentConfig {
  return {
    abaReceiver: process.env.PAYMENT_RECEIVER_ABA?.trim() || 'SAN SIVANN',
    wingReceiver: process.env.PAYMENT_RECEIVER_WING?.trim() || 'SAN SIVANN (KHQR)',
    bankReceiver: process.env.PAYMENT_RECEIVER_BANK?.trim() || 'SAN SIVANN (ABA / ACLEDA / Wing / KHQR)',
    khrRate: KHR_PER_USD,
  };
}

function getAdmins(): StoredAdmin[] {
  return readJsonFile<StoredAdmin[]>('admins.json', []);
}

function saveAdmins(admins: StoredAdmin[]): void {
  writeJsonFileAtomic('admins.json', admins);
}

function hasEnvAdminOverride(): boolean {
  return Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim().length > 0);
}

function authenticateEnvAdmin(username: string, password: string): StoredAdmin | null {
  const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!envPass) return null;
  const envUser = process.env.ADMIN_INITIAL_USERNAME?.trim() || 'owner';
  if (username.toLowerCase() !== envUser.toLowerCase()) return null;

  const a = Buffer.from(password);
  const b = Buffer.from(envPass);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const admins = getAdmins();
  let existing = admins.find((entry) => entry.username.toLowerCase() === envUser.toLowerCase());
  if (!existing) {
    const { hash, salt } = hashPassword(envPass);
    existing = {
      id: 'admin-env-owner',
      username: envUser,
      displayName: 'Network Owner',
      role: 'owner',
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    saveAdmins([existing, ...admins]);
  }
  return existing;
}

function requireAdmin(allowedRoles?: AdminRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req.headers.authorization);
    const adminId = getSessionAdminId(token);
    if (!adminId || !token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const admins = getAdmins();
    const admin = admins.find((a) => a.id === adminId);
    if (!admin || !admin.active) {
      revokeSession(token);
      res.status(401).json({ error: 'Session expired or account disabled.' });
      return;
    }

    if (allowedRoles && !allowedRoles.includes(admin.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }

    req.admin = admin;
    req.token = token;
    next();
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ── Public Real-Time Server Status API (Queries actual IP) ──────────────

  app.get('/api/servers', async (_req, res) => {
    const storedServers = readJsonFile<ServerRecord[]>('servers.json', []);
    const liveServers = await Promise.all(
      storedServers.map(async (server) => {
        if (server.status === 'maintenance') {
          return {
            ...server,
            onlinePlayers: 0,
            pingMs: 0,
            realtimeSource: 'maintenance' as const,
            activePlayers: [],
          };
        }
        const ping = await queryMinecraftServerRealtime(server.address);
        return {
          ...server,
          status: ping.online ? ('online' as const) : ('offline' as const),
          onlinePlayers: ping.online ? ping.onlinePlayers : 0,
          maxPlayers: ping.online ? ping.maxPlayers : server.maxPlayers,
          pingMs: ping.online ? ping.pingMs : 0,
          version: ping.version || server.version,
          motd: ping.motd,
          realtimeSource: ping.online ? ('live_ip' as const) : ('offline' as const),
          activePlayers: ping.playersSample,
        };
      })
    );

    const totalOnline = liveServers.reduce((sum, s) => sum + (s.onlinePlayers ?? 0), 0);
    const totalMax = liveServers.reduce((sum, s) => sum + s.maxPlayers, 0);
    res.json({
      totalOnline,
      totalMax,
      servers: liveServers,
    });
  });

  // ── Public News API ─────────────────────────────────────────────────────

  app.get('/api/news', (_req, res) => {
    const articles = readJsonFile<NewsArticle[]>('news.json', []);
    const published = articles
      .filter((a) => a.published)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      });
    res.json({ articles: published });
  });

  // ── Public Store & Player Verification API ──────────────────────────────

  app.get('/api/store', (_req, res) => {
    const raw = readRawDataFile('store-items.json');
    const validation = validateStoreCatalog(raw);
    res.json({
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      items: validation.items,
      paymentConfig: getPaymentConfig(),
    });
  });

  app.get('/api/store/recent', (_req, res) => {
    const orders = readJsonFile<StoreOrder[]>('orders.json', []);
    const recent = orders
      .filter((order) => order.status !== 'refunded')
      .slice(0, 5)
      .map((order) => ({
        id: order.id,
        playerName: order.playerName,
        accountType: order.accountType,
        targetServer: order.targetServer,
        itemName: order.items[0]?.name ?? 'Store Package',
        itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
        createdAt: order.createdAt,
      }));
    res.json({ recent });
  });

  app.post('/api/players/verify', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`verify:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many verification checks. Please wait a minute.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const accountType = typeof req.body?.accountType === 'string' ? req.body.accountType.trim() : '';
    const registeredConfirmed = Boolean(req.body?.registeredConfirmed);

    if (accountType !== 'cracked' && accountType !== 'premium' && accountType !== 'bedrock') {
      res.status(400).json({ error: 'Select account type: Cracked, Premium, or Bedrock.' });
      return;
    }

    const formatCheck = validatePlayerUsernameForType(username, accountType as AccountType);
    if (!formatCheck.ok) {
      res.status(400).json({ error: formatCheck.error });
      return;
    }

    if (accountType === 'cracked') {
      if (!registeredConfirmed) {
        res.status(400).json({
          error: 'Cracked/offline accounts must confirm they have registered (/register) and joined CLUBKHMER first.',
        });
        return;
      }
      res.json({
        verified: true,
        accountType: 'cracked',
        username: formatCheck.normalized,
        notice: 'Offline/Cracked account confirmed. Make sure you registered and joined CLUBKHMER before paying.',
      });
      return;
    }

    if (accountType === 'bedrock') {
      res.json({
        verified: true,
        accountType: 'bedrock',
        username: formatCheck.normalized,
        notice: 'Bedrock account verified for crossplay. Bedrock players join without login or register.',
      });
      return;
    }

    // Premium Java check against Mojang's official API
    const mojang = await verifyMojangPremiumAccount(formatCheck.normalized);
    if (!mojang.found) {
      res.status(404).json({ error: mojang.error });
      return;
    }
    res.json({
      verified: true,
      accountType: 'premium',
      username: mojang.name,
      uuid: mojang.uuid,
      notice: `Premium Java account "${mojang.name}" verified. Premium accounts join CLUBKHMER without login or register.`,
    });
  });

  app.post('/api/orders', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`order:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many order submissions. Please wait a moment.' });
      return;
    }

    const rawStore = readRawDataFile('store-items.json');
    const catalog = validateStoreCatalog(rawStore);
    if (catalog.comingSoon) {
      res.status(409).json({ error: 'The store is currently coming soon and not accepting orders.' });
      return;
    }

    const parsed = validateOrderInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const totals = calculateOrderTotals(catalog.items, parsed.data.items, KHR_PER_USD);
    if (!totals.ok) {
      res.status(400).json({ error: totals.error });
      return;
    }

    const orders = readJsonFile<StoreOrder[]>('orders.json', []);
    const now = new Date().toISOString();
    const order: StoreOrder = {
      id: generateOrderId(orders.length),
      playerName: parsed.data.playerName,
      accountType: parsed.data.accountType,
      playerVerified: parsed.data.playerVerified,
      targetServer: parsed.data.targetServer,
      contactEmail: parsed.data.contactEmail,
      paymentMethod: parsed.data.paymentMethod,
      sourceBank: parsed.data.sourceBank,
      paymentReference: parsed.data.paymentReference,
      items: totals.items,
      totalUsd: totals.totalUsd,
      totalKhr: totals.totalKhr,
      status: 'pending_verification',
      createdAt: now,
      updatedAt: now,
      notes: parsed.data.notes,
    };

    orders.unshift(order);
    writeJsonFileAtomic('orders.json', orders);
    res.status(201).json({ order });
  });

  // ── Custom Admin Auth API (No Google Accounts) ──────────────────────────

  app.get('/api/auth/status', (_req, res) => {
    const admins = getAdmins();
    const needsSetup = admins.length === 0 && !hasEnvAdminOverride();
    res.json({
      needsSetup,
      envOverrideActive: hasEnvAdminOverride(),
      adminCount: admins.length,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`setup:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }

    const admins = getAdmins();
    if (admins.length > 0 || hasEnvAdminOverride()) {
      res.status(409).json({ error: 'Admin setup is already completed. Please sign in.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!validateAdminUsername(username)) {
      res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 60) {
      res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
      return;
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const owner: StoredAdmin = {
      id: `admin-${crypto.randomBytes(6).toString('hex')}`,
      username,
      displayName,
      role: 'owner',
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: now,
      lastLoginAt: now,
    };

    saveAdmins([owner]);
    const session = createSession(owner.id);
    clearRateLimit(`setup:${ip}`);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      admin: toPublicAdmin(owner),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envMatch = authenticateEnvAdmin(username, password);
    if (envMatch) {
      const session = createSession(envMatch.id);
      clearRateLimit(`login:${ip}`);
      res.json({ token: session.token, expiresAt: session.expiresAt, admin: toPublicAdmin(envMatch) });
      return;
    }

    const admins = getAdmins();
    const admin = admins.find((entry) => entry.username.toLowerCase() === username.toLowerCase());
    if (!admin || !verifyPassword(password, admin.passwordHash, admin.passwordSalt)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    if (!admin.active) {
      res.status(403).json({ error: 'This admin account is disabled. Contact the network owner.' });
      return;
    }

    admin.lastLoginAt = new Date().toISOString();
    saveAdmins(admins);

    const session = createSession(admin.id);
    clearRateLimit(`login:${ip}`);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      admin: toPublicAdmin(admin),
    });
  });

  app.get('/api/auth/me', requireAdmin(), (req: AuthedRequest, res) => {
    res.json({ admin: toPublicAdmin(req.admin!) });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    revokeSession(extractBearerToken(req.headers.authorization));
    res.json({ ok: true });
  });

  // ── Admin Custom Game Modes CRUD ────────────────────────────────────────

  app.get('/api/admin/modes', requireAdmin(['owner', 'editor', 'moderator']), (_req, res) => {
    const servers = readJsonFile<ServerRecord[]>('servers.json', []);
    res.json({ modes: servers[0]?.gameModes ?? [] });
  });

  app.post('/api/admin/modes', requireAdmin(['owner', 'editor']), (req, res) => {
    const parsed = validateGameModeInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const servers = readJsonFile<ServerRecord[]>('servers.json', []);
    if (servers.length === 0) {
      res.status(404).json({ error: 'Server record not found.' });
      return;
    }
    const created: GameMode = {
      id: `mode-${crypto.randomBytes(5).toString('hex')}`,
      ...parsed.data,
    };
    servers[0].gameModes.push(created);
    writeJsonFileAtomic('servers.json', servers);
    res.status(201).json({ mode: created });
  });

  app.put('/api/admin/modes/:id', requireAdmin(['owner', 'editor']), (req, res) => {
    const parsed = validateGameModeInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const servers = readJsonFile<ServerRecord[]>('servers.json', []);
    if (servers.length === 0) {
      res.status(404).json({ error: 'Server record not found.' });
      return;
    }
    const idx = servers[0].gameModes.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Game mode not found.' });
      return;
    }
    servers[0].gameModes[idx] = {
      ...servers[0].gameModes[idx],
      ...parsed.data,
    };
    writeJsonFileAtomic('servers.json', servers);
    res.json({ mode: servers[0].gameModes[idx] });
  });

  app.delete('/api/admin/modes/:id', requireAdmin(['owner', 'editor']), (req, res) => {
    const servers = readJsonFile<ServerRecord[]>('servers.json', []);
    if (servers.length === 0) {
      res.status(404).json({ error: 'Server record not found.' });
      return;
    }
    const before = servers[0].gameModes.length;
    servers[0].gameModes = servers[0].gameModes.filter((m) => m.id !== req.params.id);
    if (servers[0].gameModes.length === before) {
      res.status(404).json({ error: 'Game mode not found.' });
      return;
    }
    writeJsonFileAtomic('servers.json', servers);
    res.json({ ok: true });
  });

  // ── Admin News Management ───────────────────────────────────────────────

  app.get('/api/admin/news', requireAdmin(['owner', 'editor', 'moderator']), (_req, res) => {
    const articles = readJsonFile<NewsArticle[]>('news.json', []);
    articles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    res.json({ articles });
  });

  app.post('/api/admin/news', requireAdmin(['owner', 'editor']), (req: AuthedRequest, res) => {
    const parsed = validateNewsInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const articles = readJsonFile<NewsArticle[]>('news.json', []);
    const article: NewsArticle = {
      id: `news-${crypto.randomBytes(5).toString('hex')}`,
      ...parsed.data,
      author: parsed.data.author || req.admin!.displayName,
      publishedAt: new Date().toISOString(),
    };
    articles.unshift(article);
    writeJsonFileAtomic('news.json', articles);
    res.status(201).json({ article });
  });

  app.put('/api/admin/news/:id', requireAdmin(['owner', 'editor']), (req, res) => {
    const parsed = validateNewsInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const articles = readJsonFile<NewsArticle[]>('news.json', []);
    const idx = articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    articles[idx] = {
      ...articles[idx],
      ...parsed.data,
    };
    writeJsonFileAtomic('news.json', articles);
    res.json({ article: articles[idx] });
  });

  app.delete('/api/admin/news/:id', requireAdmin(['owner', 'editor']), (req, res) => {
    const articles = readJsonFile<NewsArticle[]>('news.json', []);
    const next = articles.filter((a) => a.id !== req.params.id);
    if (next.length === articles.length) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    writeJsonFileAtomic('news.json', next);
    res.json({ ok: true });
  });

  // ── Admin Accounts Management ───────────────────────────────────────────

  app.get('/api/admin/accounts', requireAdmin(['owner', 'editor', 'moderator']), (_req, res) => {
    res.json({ admins: getAdmins().map(toPublicAdmin) });
  });

  app.post('/api/admin/accounts', requireAdmin(['owner']), (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!validateAdminUsername(username)) {
      res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' });
      return;
    }
    if (displayName.length < 2 || displayName.length > 60) {
      res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
      return;
    }
    if (!validateAdminRole(role)) {
      res.status(400).json({ error: 'Role must be owner, editor, or moderator.' });
      return;
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }

    const admins = getAdmins();
    if (admins.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'An admin account with this username already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created: StoredAdmin = {
      id: `admin-${crypto.randomBytes(6).toString('hex')}`,
      username,
      displayName,
      role,
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };

    admins.push(created);
    saveAdmins(admins);
    res.status(201).json({ admin: toPublicAdmin(created) });
  });

  app.patch('/api/admin/accounts/:id', requireAdmin(['owner']), (req: AuthedRequest, res) => {
    const admins = getAdmins();
    const target = admins.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    if (typeof req.body?.active === 'boolean' && !req.body.active) {
      const check = canRemoveOrDeactivateAdmin(admins, target.id, req.admin!.id);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      target.active = false;
      revokeAdminSessions(target.id);
    } else if (typeof req.body?.active === 'boolean' && req.body.active) {
      target.active = true;
    }

    if (typeof req.body?.role === 'string') {
      if (!validateAdminRole(req.body.role)) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      if (target.role === 'owner' && req.body.role !== 'owner') {
        const activeOwners = admins.filter((a) => a.role === 'owner' && a.active);
        if (activeOwners.length <= 1) {
          res.status(400).json({ error: 'Cannot demote the last active owner.' });
          return;
        }
      }
      target.role = req.body.role;
    }

    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      const pwdErr = validatePasswordStrength(req.body.newPassword);
      if (pwdErr) {
        res.status(400).json({ error: pwdErr });
        return;
      }
      const { hash, salt } = hashPassword(req.body.newPassword);
      target.passwordHash = hash;
      target.passwordSalt = salt;
      if (target.id !== req.admin!.id) {
        revokeAdminSessions(target.id);
      }
    }

    saveAdmins(admins);
    res.json({ admin: toPublicAdmin(target) });
  });

  app.delete('/api/admin/accounts/:id', requireAdmin(['owner']), (req: AuthedRequest, res) => {
    const admins = getAdmins();
    const check = canRemoveOrDeactivateAdmin(admins, req.params.id, req.admin!.id);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const next = admins.filter((a) => a.id !== req.params.id);
    saveAdmins(next);
    revokeAdminSessions(req.params.id);
    res.json({ ok: true });
  });

  // ── Admin Orders & Store File Control ───────────────────────────────────

  app.get('/api/admin/orders', requireAdmin(['owner', 'editor', 'moderator']), (_req, res) => {
    res.json({ orders: readJsonFile<StoreOrder[]>('orders.json', []) });
  });

  app.patch('/api/admin/orders/:id', requireAdmin(['owner', 'editor']), (req, res) => {
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    const allowed: OrderStatus[] = ['pending_verification', 'completed', 'refunded'];
    if (!allowed.includes(status as OrderStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const orders = readJsonFile<StoreOrder[]>('orders.json', []);
    const target = orders.find((o) => o.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    target.status = status as OrderStatus;
    target.updatedAt = new Date().toISOString();
    writeJsonFileAtomic('orders.json', orders);
    res.json({ order: target });
  });

  app.get('/api/admin/store-file', requireAdmin(['owner', 'editor', 'moderator']), (_req, res) => {
    const raw = readRawDataFile('store-items.json') ?? '';
    const validation = validateStoreCatalog(raw);
    const example = readRawDataFile('store-items.example.json') ?? '[]';
    res.json({
      filePath: 'data/store-items.json',
      raw,
      example,
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      itemCount: validation.items.length,
    });
  });

  app.put('/api/admin/store-file', requireAdmin(['owner']), (req, res) => {
    const raw = typeof req.body?.raw === 'string' ? req.body.raw : '';
    if (raw.length > 250_000) {
      res.status(400).json({ error: 'Store file exceeds maximum allowed size.' });
      return;
    }
    if (raw.trim().length > 0) {
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
          res.status(400).json({ error: 'Store file JSON must be an array of items (or empty []).' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Store file must be valid JSON or completely empty.' });
        return;
      }
    }
    writeRawDataFileAtomic('store-items.json', raw);
    const validation = validateStoreCatalog(raw);
    res.json({
      ok: true,
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      itemCount: validation.items.length,
    });
  });

  // ── Admin Server Config & IP Control ────────────────────────────────────

  app.patch('/api/admin/servers/:id', requireAdmin(['owner', 'moderator']), (req, res) => {
    const servers = readJsonFile<ServerRecord[]>('servers.json', []);
    const target = servers.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Server not found.' });
      return;
    }
    if (req.body?.status === 'online' || req.body?.status === 'maintenance') {
      target.status = req.body.status;
    }
    if (typeof req.body?.address === 'string') {
      const nextAddr = req.body.address.trim();
      if (!isValidServerAddress(nextAddr)) {
        res.status(400).json({ error: 'Enter a valid public server domain or IPv4 address.' });
        return;
      }
      target.address = nextAddr;
      clearServerPingCache();
    }
    if (typeof req.body?.bedrockPort === 'number' && Number.isInteger(req.body.bedrockPort)) {
      if (req.body.bedrockPort >= 1 && req.body.bedrockPort <= 65535) {
        target.bedrockPort = req.body.bedrockPort;
      }
    }
    if (typeof req.body?.tagline === 'string' && req.body.tagline.trim().length >= 5) {
      target.tagline = req.body.tagline.trim().slice(0, 140);
    }
    if (typeof req.body?.version === 'string' && req.body.version.trim().length >= 1) {
      target.version = req.body.version.trim().slice(0, 40);
    }
    writeJsonFileAtomic('servers.json', servers);
    res.json({ server: target });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CLUBKHMER server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
