import crypto from 'node:crypto';
import type { PublicAdmin, StoredAdmin } from './types';

const SCRYPT_KEYLEN = 64;
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface SessionRecord {
  adminId: string;
  createdAt: number;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  if (!password || !storedHash || !storedSalt) return false;
  try {
    const derived = crypto.scryptSync(password, storedSalt, SCRYPT_KEYLEN);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(adminId: string): { token: string; expiresAt: string } {
  cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(hashToken(token), {
    adminId,
    createdAt: Date.now(),
    expiresAt,
  });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function getSessionAdminId(token: string | undefined | null): string | null {
  if (!token) return null;
  const key = hashToken(token);
  const record = sessions.get(key);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(key);
    return null;
  }
  return record.adminId;
}

export function revokeSession(token: string | undefined | null): void {
  if (!token) return;
  sessions.delete(hashToken(token));
}

export function revokeAdminSessions(adminId: string): void {
  for (const [key, value] of sessions.entries()) {
    if (value.adminId === adminId) {
      sessions.delete(key);
    }
  }
}

export function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [key, value] of sessions.entries()) {
    if (now > value.expiresAt) {
      sessions.delete(key);
    }
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

export function checkRateLimit(key: string, maxAttempts = 12, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

export function toPublicAdmin(admin: StoredAdmin): PublicAdmin {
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
