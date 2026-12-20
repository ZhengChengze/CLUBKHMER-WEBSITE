import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.cwd(), 'data');

const ALLOWED_FILES = new Set([
  'servers.json',
  'news.json',
  'store-items.json',
  'store-items.example.json',
  'orders.json',
  'admins.json',
]);

function resolveSafeDataPath(filename: string): string {
  if (!ALLOWED_FILES.has(filename)) {
    throw new Error(`Disallowed data file: ${filename}`);
  }
  const resolved = path.resolve(DATA_DIR, filename);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolved;
}

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readRawDataFile(filename: string): string | null {
  ensureDataDir();
  const target = resolveSafeDataPath(filename);
  if (!fs.existsSync(target)) {
    return null;
  }
  return fs.readFileSync(target, 'utf-8');
}

export function readJsonFile<T>(filename: string, fallback: T): T {
  const raw = readRawDataFile(filename);
  if (raw === null || raw.trim().length === 0) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonFileAtomic<T>(filename: string, data: T): void {
  ensureDataDir();
  const target = resolveSafeDataPath(filename);
  const tempName = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const payload = JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(tempName, payload, 'utf-8');
  fs.renameSync(tempName, target);
}

export function writeRawDataFileAtomic(filename: string, raw: string): void {
  ensureDataDir();
  const target = resolveSafeDataPath(filename);
  const tempName = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempName, raw, 'utf-8');
  fs.renameSync(tempName, target);
}
