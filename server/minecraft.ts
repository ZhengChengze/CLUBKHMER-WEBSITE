import type { ActivePlayer } from './types';

export interface LivePingResult {
  online: boolean;
  onlinePlayers: number;
  maxPlayers: number;
  version: string;
  motd: string;
  pingMs: number;
  playersSample: ActivePlayer[];
}

const CACHE_TTL_MS = 10_000;
const pingCache = new Map<string, { expiresAt: number; data: LivePingResult }>();

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '0.0.0.0' || lower.endsWith('.local')) return true;
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return true;
  return false;
}

export function isValidServerAddress(address: string): boolean {
  const trimmed = address.trim();
  if (!trimmed || trimmed.length > 120) return false;
  const host = trimmed.split(':')[0];
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) return false;
  if (isPrivateOrLocalHost(host)) return false;
  return host.includes('.');
}

export async function queryMinecraftServerRealtime(address: string): Promise<LivePingResult> {
  const cleanAddress = address.trim();
  if (!isValidServerAddress(cleanAddress)) {
    return {
      online: false,
      onlinePlayers: 0,
      maxPlayers: 0,
      version: '',
      motd: '',
      pingMs: 0,
      playersSample: [],
    };
  }

  const cached = pingCache.get(cleanAddress);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://api.mcsrvstat.us/3/${encodeURIComponent(cleanAddress)}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CLUBKHMER-Status/1.0',
      },
    });
    const pingMs = Math.max(1, Date.now() - startedAt);

    if (!response.ok) {
      throw new Error(`Status API HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      online?: boolean;
      version?: string;
      players?: {
        online?: number;
        max?: number;
        list?: Array<{ name?: string; uuid?: string }>;
      };
      motd?: { clean?: string[] };
    };

    const online = Boolean(payload.online);
    const onlinePlayers = online && typeof payload.players?.online === 'number' ? payload.players.online : 0;
    const maxPlayers = online && typeof payload.players?.max === 'number' ? payload.players.max : 0;
    const motd = Array.isArray(payload.motd?.clean) ? payload.motd.clean.join(' ').trim() : '';
    const version = typeof payload.version === 'string' ? payload.version.trim() : '';

    const playersSample: ActivePlayer[] =
      online && Array.isArray(payload.players?.list)
        ? payload.players.list
            .filter((p) => typeof p?.name === 'string' && p.name.trim().length > 0)
            .slice(0, 50)
            .map((p) => ({
              username: p.name!.trim(),
              rank: 'Player',
              mode: 'Online',
              sessionMinutes: 0,
              pingMs,
            }))
        : [];

    const result: LivePingResult = {
      online,
      onlinePlayers,
      maxPlayers,
      version,
      motd,
      pingMs: online ? pingMs : 0,
      playersSample,
    };

    pingCache.set(cleanAddress, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    const offline: LivePingResult = {
      online: false,
      onlinePlayers: 0,
      maxPlayers: 0,
      version: '',
      motd: '',
      pingMs: 0,
      playersSample: [],
    };
    pingCache.set(cleanAddress, { data: offline, expiresAt: Date.now() + 5000 });
    return offline;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyMojangPremiumAccount(
  username: string
): Promise<{ found: true; name: string; uuid: string } | { found: false; error: string }> {
  const clean = username.trim();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(clean)) {
    return { found: false, error: 'Java username must be 3–16 letters, numbers, or underscores.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(
      `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(clean)}`,
      { signal: controller.signal }
    );
    if (res.status === 204 || res.status === 404) {
      return {
        found: false,
        error: 'No Premium Java account found with that username. If you use a cracked launcher, select Cracked (Offline).',
      };
    }
    if (!res.ok) {
      return {
        found: false,
        error: 'Unable to reach Mojang verification right now. Please try again in a moment.',
      };
    }
    const data = (await res.json()) as { id?: string; name?: string };
    if (typeof data?.name === 'string' && typeof data?.id === 'string') {
      return { found: true, name: data.name, uuid: data.id };
    }
    return { found: false, error: 'Mojang returned an unexpected profile response.' };
  } catch {
    return {
      found: false,
      error: 'Mojang verification timed out. Please try again or double-check your connection.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function clearServerPingCache(): void {
  pingCache.clear();
}
