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
} from '../server/logic';
import {
  clearServerPingCache,
  isValidServerAddress,
  queryMinecraftServerRealtime,
  verifyMojangPremiumAccount,
} from '../server/minecraft';
import type {
  AccountType,
  AdminRole,
  GameMode,
  NewsArticle,
  OrderLineItem,
  OrderStatus,
  PaymentConfig,
  PaymentMethod,
  PublicAdmin,
  ServerKey,
  ServerRecord,
  ServerRule,
  ServerScope,
  StoreOrder,
  StoredAdmin,
} from '../server/types';

// Minimal structural types for Cloudflare Workers + D1 so tsc passes without extra devDeps
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { changes: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  DB: D1Database;
  ASSETS: AssetsFetcher;
  ADMIN_INITIAL_USERNAME?: string;
  ADMIN_INITIAL_PASSWORD?: string;
  PAYMENT_RECEIVER_ABA?: string;
  PAYMENT_RECEIVER_WING?: string;
  PAYMENT_RECEIVER_BANK?: string;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const STORE_EXAMPLE_JSON = JSON.stringify(
  [
    {
      id: 'ck-vip-rank',
      name: 'VIP Rank (Example)',
      server: 'CLUBKHMER',
      category: 'Ranks',
      priceUsd: 5.0,
      currency: 'USD',
      description: 'Example rank template. Replace with your real CLUBKHMER store packages.',
      perks: ['[VIP] Chat prefix', 'Extra /sethome slots', 'Access to VIP cosmetics'],
      inStock: true,
      featured: true,
      badge: 'Popular',
      deliveryNote: 'Delivered after payment verification.',
    },
  ],
  null,
  2
);

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function timingSafeEqualString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltHex ?? randomHex(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(salt);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hash: bytesToHex(new Uint8Array(bits)),
    salt,
  };
}

async function verifyPassword(password: string, expectedHash: string, salt: string): Promise<boolean> {
  const derived = await hashPassword(password, salt);
  return timingSafeEqualString(derived.hash, expectedHash);
}

function toPublicAdmin(admin: StoredAdmin): PublicAdmin {
  return {
    id: admin.id,
    username: admin.username,
    displayName: admin.displayName,
    role: admin.role,
    active: admin.active,
    createdAt: admin.createdAt,
    lastLoginAt: admin.lastLoginAt,
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function extractBearerToken(headerValue: string | null): string | null {
  if (!headerValue || !headerValue.startsWith('Bearer ')) return null;
  const token = headerValue.slice(7).trim();
  return token.length > 10 ? token : null;
}

function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}

function getPaymentConfig(env: Env): PaymentConfig {
  return {
    abaReceiver: env.PAYMENT_RECEIVER_ABA?.trim() || 'SAN SIVANN',
    wingReceiver: env.PAYMENT_RECEIVER_WING?.trim() || 'SAN SIVANN (KHQR)',
    bankReceiver: env.PAYMENT_RECEIVER_BANK?.trim() || 'SAN SIVANN (ABA / ACLEDA / Wing / KHQR)',
    khrRate: KHR_PER_USD,
  };
}

function hasEnvAdminOverride(env: Env): boolean {
  return Boolean(env.ADMIN_INITIAL_PASSWORD && env.ADMIN_INITIAL_PASSWORD.trim().length > 0);
}

// ── D1 Row Mappers ──────────────────────────────────────────────────────────

function mapAdminRow(row: Record<string, unknown>): StoredAdmin {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: String(row.role) as AdminRole,
    active: Number(row.active) === 1,
    passwordHash: String(row.password_hash),
    passwordSalt: String(row.password_salt),
    createdAt: String(row.created_at),
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
  };
}

function mapModeRow(row: Record<string, unknown>): GameMode {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category),
    version: String(row.version),
    maxPlayers: Number(row.max_players),
    basePlayers: Number(row.base_players),
    description: String(row.description),
  };
}

function mapNewsRow(row: Record<string, unknown>): NewsArticle {
  return {
    id: String(row.id),
    title: String(row.title),
    server: String(row.server) as ServerScope,
    category: String(row.category),
    author: String(row.author),
    publishedAt: String(row.published_at),
    pinned: Number(row.pinned) === 1,
    published: Number(row.published) === 1,
    summary: String(row.summary),
    content: String(row.content),
  };
}

function mapOrderRow(row: Record<string, unknown>): StoreOrder {
  let items: OrderLineItem[] = [];
  try {
    const parsed = JSON.parse(String(row.items_json));
    if (Array.isArray(parsed)) items = parsed as OrderLineItem[];
  } catch {
    items = [];
  }
  return {
    id: String(row.id),
    playerName: String(row.player_name),
    accountType: String(row.account_type) as AccountType,
    playerVerified: Number(row.player_verified) === 1,
    targetServer: String(row.target_server) as ServerKey,
    contactEmail: String(row.contact_email),
    paymentMethod: String(row.payment_method) as PaymentMethod,
    sourceBank: row.source_bank ? String(row.source_bank) : undefined,
    paymentReference: String(row.payment_reference),
    items,
    totalUsd: Number(row.total_usd),
    totalKhr: Number(row.total_khr),
    status: String(row.status) as OrderStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

async function getAllAdmins(db: D1Database): Promise<StoredAdmin[]> {
  const { results } = await db.prepare('SELECT * FROM admins ORDER BY created_at ASC').all();
  return results.map(mapAdminRow);
}

async function createSession(db: D1Database, adminId: string): Promise<{ token: string; expiresAt: number }> {
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await db
    .prepare('INSERT INTO admin_sessions (token_hash, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, adminId, expiresAt, new Date().toISOString())
    .run();
  return { token, expiresAt };
}

async function revokeSession(db: D1Database, token: string | null): Promise<void> {
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
}

async function revokeAdminSessions(db: D1Database, adminId: string): Promise<void> {
  await db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').bind(adminId).run();
}

async function authenticateRequest(
  request: Request,
  db: D1Database,
  allowedRoles?: AdminRole[]
): Promise<{ admin: StoredAdmin; token: string } | { error: Response }> {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return { error: json({ error: 'Authentication required.' }, 401) };

  const tokenHash = await sha256Hex(token);
  const sessionRow = await db
    .prepare('SELECT admin_id, expires_at FROM admin_sessions WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ admin_id: string; expires_at: number }>();

  if (!sessionRow || Date.now() > Number(sessionRow.expires_at)) {
    await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
    return { error: json({ error: 'Session expired. Please sign in again.' }, 401) };
  }

  const adminRow = await db
    .prepare('SELECT * FROM admins WHERE id = ?')
    .bind(sessionRow.admin_id)
    .first();

  if (!adminRow) {
    await revokeSession(db, token);
    return { error: json({ error: 'Session expired or account removed.' }, 401) };
  }

  const admin = mapAdminRow(adminRow);
  if (!admin.active) {
    await revokeSession(db, token);
    return { error: json({ error: 'Session expired or account disabled.' }, 401) };
  }

  if (allowedRoles && !allowedRoles.includes(admin.role)) {
    return { error: json({ error: 'Insufficient permissions for this action.' }, 403) };
  }

  return { admin, token };
}

async function authenticateEnvAdmin(env: Env, username: string, password: string): Promise<StoredAdmin | null> {
  const envPass = env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!envPass) return null;
  const envUser = env.ADMIN_INITIAL_USERNAME?.trim() || 'owner';
  if (username.toLowerCase() !== envUser.toLowerCase()) return null;
  if (!timingSafeEqualString(password, envPass)) return null;

  const existingRow = await env.DB.prepare('SELECT * FROM admins WHERE lower(username) = lower(?)')
    .bind(envUser)
    .first();

  const now = new Date().toISOString();
  if (existingRow) {
    const existing = mapAdminRow(existingRow);
    await env.DB.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').bind(now, existing.id).run();
    existing.lastLoginAt = now;
    return existing;
  }

  const { hash, salt } = await hashPassword(envPass);
  const created: StoredAdmin = {
    id: 'admin-env-owner',
    username: envUser,
    displayName: 'Network Owner',
    role: 'owner',
    active: true,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: now,
  };
  await env.DB.prepare(
    `INSERT INTO admins (id, username, display_name, role, active, password_hash, password_salt, created_at, last_login_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
  )
    .bind(created.id, created.username, created.displayName, created.role, hash, salt, now, now)
    .run();
  return created;
}

async function getStoreRawJson(db: D1Database): Promise<string> {
  const row = await db
    .prepare("SELECT raw_json FROM store_catalog WHERE id = 'main'")
    .first<{ raw_json: string }>();
  return row?.raw_json ?? '[]';
}

async function loadPrimaryServer(db: D1Database): Promise<ServerRecord | null> {
  const row = await db.prepare('SELECT * FROM servers LIMIT 1').first();
  if (!row) return null;

  const { results: modeRows } = await db
    .prepare('SELECT * FROM game_modes WHERE server_id = ? ORDER BY sort_order ASC, created_at ASC')
    .bind(String(row.id))
    .all();

  let rules: ServerRule[] = [];
  try {
    const parsed = JSON.parse(String(row.rules_json));
    if (Array.isArray(parsed)) rules = parsed as ServerRule[];
  } catch {
    rules = [];
  }

  return {
    id: String(row.id),
    slug: String(row.slug) as ServerKey,
    name: String(row.name) as ServerKey,
    tagline: String(row.tagline),
    address: String(row.address),
    bedrockPort: Number(row.bedrock_port),
    version: String(row.version),
    region: String(row.region),
    status: String(row.status) as 'online' | 'maintenance' | 'offline',
    baseOnline: Number(row.base_online),
    maxPlayers: Number(row.max_players),
    pingMs: Number(row.ping_ms),
    uptimePercent: Number(row.uptime_percent),
    discordUrl: String(row.discord_url),
    description: String(row.description),
    gameModes: modeRows.map(mapModeRow),
    rules,
    rulesNote: row.rules_note ? String(row.rules_note) : '',
    rulesWarning: row.rules_warning ? String(row.rules_warning) : '',
    activePlayers: [],
  };
}

// ── Worker Route Handler ────────────────────────────────────────────────────

async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const db = env.DB;

  // Public: GET /api/servers (real-time IP status check)
  if (method === 'GET' && path === '/api/servers') {
    const server = await loadPrimaryServer(db);
    if (!server) return json({ totalOnline: 0, totalMax: 0, servers: [] });

    if (server.status === 'maintenance') {
      const maint: ServerRecord = {
        ...server,
        onlinePlayers: 0,
        pingMs: 0,
        realtimeSource: 'maintenance',
        activePlayers: [],
      };
      return json({ totalOnline: 0, totalMax: maint.maxPlayers, servers: [maint] });
    }

    const ping = await queryMinecraftServerRealtime(server.address);
    const live: ServerRecord = {
      ...server,
      status: ping.online ? 'online' : 'offline',
      onlinePlayers: ping.online ? ping.onlinePlayers : 0,
      maxPlayers: ping.online ? ping.maxPlayers : server.maxPlayers,
      pingMs: ping.online ? ping.pingMs : 0,
      version: ping.version || server.version,
      motd: ping.motd,
      realtimeSource: ping.online ? 'live_ip' : 'offline',
      activePlayers: ping.playersSample,
    };
    return json({
      totalOnline: live.onlinePlayers ?? 0,
      totalMax: live.maxPlayers,
      servers: [live],
    });
  }

  // Public: GET /api/news
  if (method === 'GET' && path === '/api/news') {
    const { results } = await db
      .prepare('SELECT * FROM news WHERE published = 1 ORDER BY pinned DESC, published_at DESC')
      .all();
    return json({ articles: results.map(mapNewsRow) });
  }

  // Public: GET /api/store
  if (method === 'GET' && path === '/api/store') {
    const raw = await getStoreRawJson(db);
    const validation = validateStoreCatalog(raw);
    return json({
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      items: validation.items,
      paymentConfig: getPaymentConfig(env),
    });
  }

  // Public: GET /api/store/recent
  if (method === 'GET' && path === '/api/store/recent') {
    const { results } = await db
      .prepare("SELECT * FROM orders WHERE status != 'refunded' ORDER BY created_at DESC LIMIT 5")
      .all();
    const recent = results.map(mapOrderRow).map((order) => ({
      id: order.id,
      playerName: order.playerName,
      accountType: order.accountType,
      targetServer: order.targetServer,
      itemName: order.items[0]?.name ?? 'Store Package',
      itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
      createdAt: order.createdAt,
    }));
    return json({ recent });
  }

  // Public: POST /api/players/verify
  if (method === 'POST' && path === '/api/players/verify') {
    const ip = getClientIp(request);
    if (!checkRateLimit(`verify:${ip}`, 30, 60_000)) {
      return json({ error: 'Too many verification checks. Please wait a minute.' }, 429);
    }
    const body = await readJsonBody(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const accountType = typeof body.accountType === 'string' ? body.accountType.trim() : '';
    const registeredConfirmed = Boolean(body.registeredConfirmed);

    if (accountType !== 'cracked' && accountType !== 'premium' && accountType !== 'bedrock') {
      return json({ error: 'Select account type: Cracked, Premium, or Bedrock.' }, 400);
    }
    const formatCheck = validatePlayerUsernameForType(username, accountType as AccountType);
    if (!formatCheck.ok) return json({ error: formatCheck.error }, 400);

    if (accountType === 'cracked') {
      if (!registeredConfirmed) {
        return json(
          { error: 'Cracked/offline accounts must confirm they have registered (/register) and joined CLUBKHMER first.' },
          400
        );
      }
      return json({
        verified: true,
        accountType: 'cracked',
        username: formatCheck.normalized,
        notice: 'Offline/Cracked account confirmed. Make sure you registered and joined CLUBKHMER before paying.',
      });
    }

    if (accountType === 'bedrock') {
      return json({
        verified: true,
        accountType: 'bedrock',
        username: formatCheck.normalized,
        notice: 'Bedrock account verified for crossplay. Bedrock players join without login or register.',
      });
    }

    const mojang = await verifyMojangPremiumAccount(formatCheck.normalized);
    if (!mojang.found) return json({ error: mojang.error }, 404);
    return json({
      verified: true,
      accountType: 'premium',
      username: mojang.name,
      uuid: mojang.uuid,
      notice: `Premium Java account "${mojang.name}" verified. Premium accounts join CLUBKHMER without login or register.`,
    });
  }

  // Public: POST /api/orders
  if (method === 'POST' && path === '/api/orders') {
    const ip = getClientIp(request);
    if (!checkRateLimit(`order:${ip}`, 20, 60_000)) {
      return json({ error: 'Too many order submissions. Please wait a moment.' }, 429);
    }
    const rawStore = await getStoreRawJson(db);
    const catalog = validateStoreCatalog(rawStore);
    if (catalog.comingSoon) {
      return json({ error: 'The store is currently coming soon and not accepting orders.' }, 409);
    }
    const body = await readJsonBody(request);
    const parsed = validateOrderInput(body);
    if (!parsed.ok) return json({ error: parsed.error }, 400);

    const totals = calculateOrderTotals(catalog.items, parsed.data.items, KHR_PER_USD);
    if (!totals.ok) return json({ error: totals.error }, 400);

    const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM orders').first<{ cnt: number }>();
    const existingCount = Number(countRow?.cnt ?? 0);
    const now = new Date().toISOString();
    const order: StoreOrder = {
      id: generateOrderId(existingCount),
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

    await db
      .prepare(
        `INSERT INTO orders (
          id, player_name, account_type, player_verified, target_server, contact_email,
          payment_method, source_bank, payment_reference, items_json, total_usd, total_khr, status,
          notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        order.id,
        order.playerName,
        order.accountType,
        order.playerVerified ? 1 : 0,
        order.targetServer,
        order.contactEmail,
        order.paymentMethod,
        order.sourceBank ?? null,
        order.paymentReference,
        JSON.stringify(order.items),
        order.totalUsd,
        order.totalKhr,
        order.status,
        order.notes ?? null,
        now,
        now
      )
      .run();

    return json({ order }, 201);
  }

  // ── Auth Routes ───────────────────────────────────────────────────────────

  if (method === 'GET' && path === '/api/auth/status') {
    const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    const adminCount = Number(countRow?.cnt ?? 0);
    return json({
      needsSetup: adminCount === 0 && !hasEnvAdminOverride(env),
      envOverrideActive: hasEnvAdminOverride(env),
      adminCount,
    });
  }

  if (method === 'POST' && path === '/api/auth/setup') {
    const ip = getClientIp(request);
    if (!checkRateLimit(`setup:${ip}`, 10, 60_000)) {
      return json({ error: 'Too many attempts. Please wait a minute.' }, 429);
    }
    const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    if (Number(countRow?.cnt ?? 0) > 0 || hasEnvAdminOverride(env)) {
      return json({ error: 'Admin setup is already completed. Please sign in.' }, 409);
    }
    const body = await readJsonBody(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!validateAdminUsername(username)) {
      return json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' }, 400);
    }
    if (displayName.length < 2 || displayName.length > 60) {
      return json({ error: 'Display name must be between 2 and 60 characters.' }, 400);
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) return json({ error: pwdErr }, 400);

    const { hash, salt } = await hashPassword(password);
    const now = new Date().toISOString();
    const owner: StoredAdmin = {
      id: `admin-${randomHex(6)}`,
      username,
      displayName,
      role: 'owner',
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: now,
      lastLoginAt: now,
    };

    await db
      .prepare(
        `INSERT INTO admins (id, username, display_name, role, active, password_hash, password_salt, created_at, last_login_at)
         VALUES (?, ?, ?, 'owner', 1, ?, ?, ?, ?)`
      )
      .bind(owner.id, owner.username, owner.displayName, hash, salt, now, now)
      .run();

    const session = await createSession(db, owner.id);
    clearRateLimit(`setup:${ip}`);
    return json({ token: session.token, expiresAt: session.expiresAt, admin: toPublicAdmin(owner) }, 201);
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const ip = getClientIp(request);
    if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
      return json({ error: 'Too many login attempts. Please wait a minute.' }, 429);
    }
    const body = await readJsonBody(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) return json({ error: 'Username and password are required.' }, 400);

    const envMatch = await authenticateEnvAdmin(env, username, password);
    if (envMatch) {
      const session = await createSession(db, envMatch.id);
      clearRateLimit(`login:${ip}`);
      return json({ token: session.token, expiresAt: session.expiresAt, admin: toPublicAdmin(envMatch) });
    }

    const adminRow = await db.prepare('SELECT * FROM admins WHERE lower(username) = lower(?)').bind(username).first();
    if (!adminRow) return json({ error: 'Invalid username or password.' }, 401);
    const admin = mapAdminRow(adminRow);

    const valid = await verifyPassword(password, admin.passwordHash, admin.passwordSalt);
    if (!valid) return json({ error: 'Invalid username or password.' }, 401);
    if (!admin.active) {
      return json({ error: 'This admin account is disabled. Contact the network owner.' }, 403);
    }

    admin.lastLoginAt = new Date().toISOString();
    await db.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').bind(admin.lastLoginAt, admin.id).run();

    const session = await createSession(db, admin.id);
    clearRateLimit(`login:${ip}`);
    return json({ token: session.token, expiresAt: session.expiresAt, admin: toPublicAdmin(admin) });
  }

  if (method === 'GET' && path === '/api/auth/me') {
    const auth = await authenticateRequest(request, db);
    if ('error' in auth) return auth.error;
    return json({ admin: toPublicAdmin(auth.admin) });
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    await revokeSession(db, extractBearerToken(request.headers.get('Authorization')));
    return json({ ok: true });
  }

  // ── Admin Custom Game Modes CRUD ──────────────────────────────────────────

  if (method === 'GET' && path === '/api/admin/modes') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor', 'moderator']);
    if ('error' in auth) return auth.error;
    const { results } = await db
      .prepare("SELECT * FROM game_modes WHERE server_id = 'clubkhmer' ORDER BY sort_order ASC, created_at ASC")
      .all();
    return json({ modes: results.map(mapModeRow) });
  }

  if (method === 'POST' && path === '/api/admin/modes') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const parsed = validateGameModeInput(await readJsonBody(request));
    if (!parsed.ok) return json({ error: parsed.error }, 400);

    const created: GameMode = {
      id: `mode-${randomHex(5)}`,
      ...parsed.data,
    };
    const countRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM game_modes WHERE server_id = 'clubkhmer'")
      .first<{ cnt: number }>();

    await db
      .prepare(
        `INSERT INTO game_modes (id, server_id, name, category, version, max_players, base_players, description, sort_order, created_at)
         VALUES (?, 'clubkhmer', ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .bind(
        created.id,
        created.name,
        created.category,
        created.version,
        created.maxPlayers,
        created.description,
        Number(countRow?.cnt ?? 0),
        new Date().toISOString()
      )
      .run();
    return json({ mode: created }, 201);
  }

  const modeIdMatch = path.match(/^\/api\/admin\/modes\/([^/]+)$/);
  if (modeIdMatch && method === 'PUT') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const parsed = validateGameModeInput(await readJsonBody(request));
    if (!parsed.ok) return json({ error: parsed.error }, 400);
    const id = decodeURIComponent(modeIdMatch[1]);
    const res = await db
      .prepare(
        `UPDATE game_modes SET name = ?, category = ?, version = ?, max_players = ?, description = ?
         WHERE id = ? AND server_id = 'clubkhmer'`
      )
      .bind(parsed.data.name, parsed.data.category, parsed.data.version, parsed.data.maxPlayers, parsed.data.description, id)
      .run();
    if (res.meta.changes === 0) return json({ error: 'Game mode not found.' }, 404);
    return json({ mode: { id, ...parsed.data } });
  }

  if (modeIdMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const id = decodeURIComponent(modeIdMatch[1]);
    const res = await db.prepare('DELETE FROM game_modes WHERE id = ?').bind(id).run();
    if (res.meta.changes === 0) return json({ error: 'Game mode not found.' }, 404);
    return json({ ok: true });
  }

  // ── Admin News CRUD ───────────────────────────────────────────────────────

  if (method === 'GET' && path === '/api/admin/news') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor', 'moderator']);
    if ('error' in auth) return auth.error;
    const { results } = await db.prepare('SELECT * FROM news ORDER BY published_at DESC').all();
    return json({ articles: results.map(mapNewsRow) });
  }

  if (method === 'POST' && path === '/api/admin/news') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const parsed = validateNewsInput(await readJsonBody(request));
    if (!parsed.ok) return json({ error: parsed.error }, 400);

    const article: NewsArticle = {
      id: `news-${randomHex(5)}`,
      ...parsed.data,
      author: parsed.data.author || auth.admin.displayName,
      publishedAt: new Date().toISOString(),
    };
    await db
      .prepare(
        `INSERT INTO news (id, title, server, category, author, published_at, pinned, published, summary, content)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        article.id,
        article.title,
        article.server,
        article.category,
        article.author,
        article.publishedAt,
        article.pinned ? 1 : 0,
        article.published ? 1 : 0,
        article.summary,
        article.content
      )
      .run();
    return json({ article }, 201);
  }

  const newsIdMatch = path.match(/^\/api\/admin\/news\/([^/]+)$/);
  if (newsIdMatch && method === 'PUT') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const parsed = validateNewsInput(await readJsonBody(request));
    if (!parsed.ok) return json({ error: parsed.error }, 400);
    const id = decodeURIComponent(newsIdMatch[1]);
    const existing = await db.prepare('SELECT * FROM news WHERE id = ?').bind(id).first();
    if (!existing) return json({ error: 'News article not found.' }, 404);

    await db
      .prepare(
        `UPDATE news SET title = ?, server = ?, category = ?, author = ?, pinned = ?, published = ?, summary = ?, content = ?
         WHERE id = ?`
      )
      .bind(
        parsed.data.title,
        parsed.data.server,
        parsed.data.category,
        parsed.data.author,
        parsed.data.pinned ? 1 : 0,
        parsed.data.published ? 1 : 0,
        parsed.data.summary,
        parsed.data.content,
        id
      )
      .run();
    return json({
      article: {
        id,
        ...parsed.data,
        publishedAt: String(existing.published_at),
      },
    });
  }

  if (newsIdMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const res = await db.prepare('DELETE FROM news WHERE id = ?').bind(decodeURIComponent(newsIdMatch[1])).run();
    if (res.meta.changes === 0) return json({ error: 'News article not found.' }, 404);
    return json({ ok: true });
  }

  // ── Admin Accounts Management ─────────────────────────────────────────────

  if (method === 'GET' && path === '/api/admin/accounts') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor', 'moderator']);
    if ('error' in auth) return auth.error;
    const admins = await getAllAdmins(db);
    return json({ admins: admins.map(toPublicAdmin) });
  }

  if (method === 'POST' && path === '/api/admin/accounts') {
    const auth = await authenticateRequest(request, db, ['owner']);
    if ('error' in auth) return auth.error;
    const body = await readJsonBody(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const role = typeof body.role === 'string' ? body.role.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!validateAdminUsername(username)) {
      return json({ error: 'Username must be 3–32 characters (letters, numbers, _, ., -).' }, 400);
    }
    if (displayName.length < 2 || displayName.length > 60) {
      return json({ error: 'Display name must be between 2 and 60 characters.' }, 400);
    }
    if (!validateAdminRole(role)) {
      return json({ error: 'Role must be owner, editor, or moderator.' }, 400);
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) return json({ error: pwdErr }, 400);

    const existing = await db.prepare('SELECT id FROM admins WHERE lower(username) = lower(?)').bind(username).first();
    if (existing) return json({ error: 'An admin account with this username already exists.' }, 409);

    const { hash, salt } = await hashPassword(password);
    const created: StoredAdmin = {
      id: `admin-${randomHex(6)}`,
      username,
      displayName,
      role,
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
    await db
      .prepare(
        `INSERT INTO admins (id, username, display_name, role, active, password_hash, password_salt, created_at, last_login_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, NULL)`
      )
      .bind(created.id, created.username, created.displayName, created.role, hash, salt, created.createdAt)
      .run();
    return json({ admin: toPublicAdmin(created) }, 201);
  }

  const accountIdMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)$/);
  if (accountIdMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, db, ['owner']);
    if ('error' in auth) return auth.error;
    const id = decodeURIComponent(accountIdMatch[1]);
    const admins = await getAllAdmins(db);
    const target = admins.find((a) => a.id === id);
    if (!target) return json({ error: 'Admin account not found.' }, 404);

    const body = await readJsonBody(request);
    if (typeof body.active === 'boolean' && !body.active) {
      const check = canRemoveOrDeactivateAdmin(admins, target.id, auth.admin.id);
      if (!check.ok) return json({ error: check.error }, 400);
      target.active = false;
      await revokeAdminSessions(db, target.id);
    } else if (typeof body.active === 'boolean' && body.active) {
      target.active = true;
    }

    if (typeof body.role === 'string') {
      if (!validateAdminRole(body.role)) return json({ error: 'Invalid role.' }, 400);
      if (target.role === 'owner' && body.role !== 'owner') {
        const activeOwners = admins.filter((a) => a.role === 'owner' && a.active);
        if (activeOwners.length <= 1) return json({ error: 'Cannot demote the last active owner.' }, 400);
      }
      target.role = body.role;
    }

    if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
      const pwdErr = validatePasswordStrength(body.newPassword);
      if (pwdErr) return json({ error: pwdErr }, 400);
      const { hash, salt } = await hashPassword(body.newPassword);
      target.passwordHash = hash;
      target.passwordSalt = salt;
      if (target.id !== auth.admin.id) {
        await revokeAdminSessions(db, target.id);
      }
    }

    await db
      .prepare('UPDATE admins SET active = ?, role = ?, password_hash = ?, password_salt = ? WHERE id = ?')
      .bind(target.active ? 1 : 0, target.role, target.passwordHash, target.passwordSalt, target.id)
      .run();
    return json({ admin: toPublicAdmin(target) });
  }

  if (accountIdMatch && method === 'DELETE') {
    const auth = await authenticateRequest(request, db, ['owner']);
    if ('error' in auth) return auth.error;
    const id = decodeURIComponent(accountIdMatch[1]);
    const admins = await getAllAdmins(db);
    const check = canRemoveOrDeactivateAdmin(admins, id, auth.admin.id);
    if (!check.ok) return json({ error: check.error }, 400);

    await db.prepare('DELETE FROM admins WHERE id = ?').bind(id).run();
    await revokeAdminSessions(db, id);
    return json({ ok: true });
  }

  // ── Admin Orders & Store File ─────────────────────────────────────────────

  if (method === 'GET' && path === '/api/admin/orders') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor', 'moderator']);
    if ('error' in auth) return auth.error;
    const { results } = await db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    return json({ orders: results.map(mapOrderRow) });
  }

  const orderIdMatch = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
  if (orderIdMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor']);
    if ('error' in auth) return auth.error;
    const body = await readJsonBody(request);
    const status = typeof body.status === 'string' ? body.status : '';
    const allowed: OrderStatus[] = ['pending_verification', 'completed', 'refunded'];
    if (!allowed.includes(status as OrderStatus)) return json({ error: 'Invalid order status.' }, 400);

    const id = decodeURIComponent(orderIdMatch[1]);
    const now = new Date().toISOString();
    const res = await db
      .prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .bind(status, now, id)
      .run();
    if (res.meta.changes === 0) return json({ error: 'Order not found.' }, 404);
    const updated = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
    return json({ order: updated ? mapOrderRow(updated) : null });
  }

  if (method === 'GET' && path === '/api/admin/store-file') {
    const auth = await authenticateRequest(request, db, ['owner', 'editor', 'moderator']);
    if ('error' in auth) return auth.error;
    const raw = await getStoreRawJson(db);
    const validation = validateStoreCatalog(raw);
    return json({
      filePath: 'D1: store_catalog (main)',
      raw,
      example: STORE_EXAMPLE_JSON,
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      itemCount: validation.items.length,
    });
  }

  if (method === 'PUT' && path === '/api/admin/store-file') {
    const auth = await authenticateRequest(request, db, ['owner']);
    if ('error' in auth) return auth.error;
    const body = await readJsonBody(request);
    const raw = typeof body.raw === 'string' ? body.raw : '';
    if (raw.length > 250_000) return json({ error: 'Store file exceeds maximum allowed size.' }, 400);

    if (raw.trim().length > 0) {
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
          return json({ error: 'Store file JSON must be an array of items (or empty []).' }, 400);
        }
      } catch {
        return json({ error: 'Store file must be valid JSON or completely empty.' }, 400);
      }
    }

    await db
      .prepare(
        `INSERT INTO store_catalog (id, raw_json, updated_at) VALUES ('main', ?, ?)
         ON CONFLICT(id) DO UPDATE SET raw_json = excluded.raw_json, updated_at = excluded.updated_at`
      )
      .bind(raw, new Date().toISOString())
      .run();

    const validation = validateStoreCatalog(raw);
    return json({
      ok: true,
      comingSoon: validation.comingSoon,
      reason: validation.reason,
      itemCount: validation.items.length,
    });
  }

  // ── Admin Server Config & IP Control ──────────────────────────────────────

  const serverIdMatch = path.match(/^\/api\/admin\/servers\/([^/]+)$/);
  if (serverIdMatch && method === 'PATCH') {
    const auth = await authenticateRequest(request, db, ['owner', 'moderator']);
    if ('error' in auth) return auth.error;
    const id = decodeURIComponent(serverIdMatch[1]);
    const target = await loadPrimaryServer(db);
    if (!target || target.id !== id) return json({ error: 'Server not found.' }, 404);

    const body = await readJsonBody(request);
    if (body.status === 'online' || body.status === 'maintenance') {
      target.status = body.status;
    }
    if (typeof body.address === 'string') {
      const nextAddr = body.address.trim();
      if (!isValidServerAddress(nextAddr)) {
        return json({ error: 'Enter a valid public server domain or IPv4 address.' }, 400);
      }
      target.address = nextAddr;
      clearServerPingCache();
    }
    if (typeof body.bedrockPort === 'number' && Number.isInteger(body.bedrockPort)) {
      if (body.bedrockPort >= 1 && body.bedrockPort <= 65535) {
        target.bedrockPort = body.bedrockPort;
      }
    }
    if (typeof body.tagline === 'string' && body.tagline.trim().length >= 5) {
      target.tagline = body.tagline.trim().slice(0, 140);
    }
    if (typeof body.version === 'string' && body.version.trim().length >= 1) {
      target.version = body.version.trim().slice(0, 40);
    }

    await db
      .prepare(
        `UPDATE servers SET status = ?, address = ?, bedrock_port = ?, tagline = ?, version = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        target.status,
        target.address,
        target.bedrockPort,
        target.tagline,
        target.version,
        new Date().toISOString(),
        target.id
      )
      .run();
    return json({ server: target });
  }

  return json({ error: 'API endpoint not found.' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
