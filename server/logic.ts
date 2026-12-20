import type {
  AccountType,
  AdminRole,
  GameMode,
  NewsArticle,
  OrderLineItem,
  PaymentMethod,
  ServerKey,
  ServerScope,
  StoreItem,
  StoredAdmin,
} from './types';

export const KHR_PER_USD = 4100;
const VALID_SCOPES: ServerScope[] = ['CLUBKHMER', 'ALL'];
const VALID_KEYS: ServerKey[] = ['CLUBKHMER'];
const VALID_ROLES: AdminRole[] = ['owner', 'editor', 'moderator'];
const VALID_PAYMENTS: PaymentMethod[] = [
  'aba',
  'acleda',
  'wing',
  'bakong_khqr',
  'other_bank',
  'aba_khqr',
  'bank_transfer',
];
const VALID_ACCOUNTS: AccountType[] = ['cracked', 'premium', 'bedrock'];

export interface StoreValidationResult {
  comingSoon: boolean;
  reason?: string;
  items: StoreItem[];
}

export function validateStoreCatalog(rawContent: string | null): StoreValidationResult {
  if (rawContent === null || rawContent.trim().length === 0) {
    return {
      comingSoon: true,
      reason: 'Store catalog file is empty.',
      items: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return {
      comingSoon: true,
      reason: 'Store catalog file contains invalid JSON.',
      items: [],
    };
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {
      comingSoon: true,
      reason: 'No store items are listed in the catalog file yet.',
      items: [],
    };
  }

  const validItems: StoreItem[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') {
      return {
        comingSoon: true,
        reason: 'Store catalog file contains an invalid item entry.',
        items: [],
      };
    }
    const obj = entry as Record<string, unknown>;
    const hasCoreFields =
      typeof obj.id === 'string' &&
      obj.id.trim().length > 0 &&
      typeof obj.name === 'string' &&
      obj.name.trim().length > 0 &&
      typeof obj.server === 'string' &&
      VALID_SCOPES.includes(obj.server as ServerScope) &&
      typeof obj.category === 'string' &&
      obj.category.trim().length > 0 &&
      typeof obj.priceUsd === 'number' &&
      Number.isFinite(obj.priceUsd) &&
      obj.priceUsd > 0 &&
      typeof obj.currency === 'string' &&
      obj.currency.trim().length > 0 &&
      typeof obj.description === 'string' &&
      obj.description.trim().length > 0 &&
      Array.isArray(obj.perks) &&
      obj.perks.length > 0 &&
      obj.perks.every((p) => typeof p === 'string' && p.trim().length > 0) &&
      typeof obj.inStock === 'boolean' &&
      typeof obj.featured === 'boolean' &&
      typeof obj.deliveryNote === 'string' &&
      obj.deliveryNote.trim().length > 0;

    if (!hasCoreFields) {
      return {
        comingSoon: true,
        reason: 'Store catalog file has incomplete item fields.',
        items: [],
      };
    }

    validItems.push({
      id: obj.id as string,
      name: obj.name as string,
      server: obj.server as ServerScope,
      category: obj.category as string,
      priceUsd: Number((obj.priceUsd as number).toFixed(2)),
      currency: obj.currency as string,
      description: obj.description as string,
      perks: (obj.perks as string[]).map((p) => p.trim()),
      inStock: obj.inStock as boolean,
      featured: obj.featured as boolean,
      badge: typeof obj.badge === 'string' && obj.badge.trim() ? obj.badge.trim() : undefined,
      deliveryNote: obj.deliveryNote as string,
    });
  }

  return {
    comingSoon: false,
    items: validItems,
  };
}

export function validatePlayerUsernameForType(username: string, accountType: AccountType): {
  ok: true;
  normalized: string;
} | { ok: false; error: string } {
  const clean = username.trim();
  if (accountType === 'bedrock') {
    if (!/^\.?[a-zA-Z0-9_ ]{3,16}$/.test(clean)) {
      return {
        ok: false,
        error: 'Bedrock gamertag must be 3–16 characters (letters, numbers, spaces, underscore, or leading dot).',
      };
    }
    return { ok: true, normalized: clean };
  }

  if (!/^[a-zA-Z0-9_]{3,16}$/.test(clean)) {
    return {
      ok: false,
      error: `${accountType === 'premium' ? 'Premium Java' : 'Cracked'} username must be 3–16 letters, numbers, or underscores.`,
    };
  }
  return { ok: true, normalized: clean };
}

export function validateGameModeInput(input: unknown): {
  ok: true;
  data: Omit<GameMode, 'id'>;
} | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid game mode payload.' };
  }
  const obj = input as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const category = typeof obj.category === 'string' ? obj.category.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const maxPlayers = typeof obj.maxPlayers === 'number' ? Math.floor(obj.maxPlayers) : 100;

  if (name.length < 2 || name.length > 48) {
    return { ok: false, error: 'Game mode name must be between 2 and 48 characters.' };
  }
  if (category.length < 2 || category.length > 32) {
    return { ok: false, error: 'Category must be between 2 and 32 characters.' };
  }
  if (version.length < 1 || version.length > 24) {
    return { ok: false, error: 'Enter a valid Minecraft version (e.g. 1.21.4).' };
  }
  if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 5000) {
    return { ok: false, error: 'Max players must be between 1 and 5000.' };
  }
  if (description.length < 5 || description.length > 280) {
    return { ok: false, error: 'Description must be between 5 and 280 characters.' };
  }

  return {
    ok: true,
    data: {
      name,
      category,
      version,
      maxPlayers,
      basePlayers: 0,
      description,
    },
  };
}

export function calculateOrderTotals(
  catalog: StoreItem[],
  requested: Array<{ itemId: string; quantity: number }>,
  khrRate = KHR_PER_USD
): { ok: true; items: OrderLineItem[]; totalUsd: number; totalKhr: number } | { ok: false; error: string } {
  if (!Array.isArray(requested) || requested.length === 0) {
    return { ok: false, error: 'Your cart is empty.' };
  }

  const catalogMap = new Map(catalog.map((item) => [item.id, item]));
  const aggregated = new Map<string, number>();

  for (const entry of requested) {
    if (!entry || typeof entry.itemId !== 'string' || !Number.isInteger(entry.quantity)) {
      return { ok: false, error: 'Invalid cart item payload.' };
    }
    if (entry.quantity < 1 || entry.quantity > 25) {
      return { ok: false, error: 'Item quantity must be between 1 and 25.' };
    }
    aggregated.set(entry.itemId, (aggregated.get(entry.itemId) ?? 0) + entry.quantity);
  }

  const lines: OrderLineItem[] = [];
  let totalUsd = 0;

  for (const [itemId, qty] of aggregated.entries()) {
    const item = catalogMap.get(itemId);
    if (!item) {
      return { ok: false, error: `Store item "${itemId}" is no longer available.` };
    }
    if (!item.inStock) {
      return { ok: false, error: `"${item.name}" is currently out of stock.` };
    }
    const lineTotalUsd = Number((item.priceUsd * qty).toFixed(2));
    lines.push({
      itemId: item.id,
      name: item.name,
      server: item.server,
      unitPriceUsd: item.priceUsd,
      quantity: qty,
      lineTotalUsd,
    });
    totalUsd += lineTotalUsd;
  }

  totalUsd = Number(totalUsd.toFixed(2));
  const totalKhr = Math.round(totalUsd * khrRate);
  return { ok: true, items: lines, totalUsd, totalKhr };
}

export function validateOrderInput(input: unknown): {
  ok: true;
  data: {
    playerName: string;
    accountType: AccountType;
    playerVerified: boolean;
    targetServer: ServerKey;
    contactEmail: string;
    paymentMethod: PaymentMethod;
    sourceBank?: string;
    paymentReference: string;
    items: Array<{ itemId: string; quantity: number }>;
    notes?: string;
  };
} | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid order payload.' };
  }
  const obj = input as Record<string, unknown>;
  const playerName = typeof obj.playerName === 'string' ? obj.playerName.trim() : '';
  const accountType = typeof obj.accountType === 'string' ? obj.accountType.trim() : '';
  const playerVerified = Boolean(obj.playerVerified);
  const contactEmail = typeof obj.contactEmail === 'string' ? obj.contactEmail.trim() : '';
  const paymentMethod = typeof obj.paymentMethod === 'string' ? obj.paymentMethod.trim() : '';
  const rawSourceBank = typeof obj.sourceBank === 'string' ? obj.sourceBank.trim() : '';
  const paymentReference = typeof obj.paymentReference === 'string' ? obj.paymentReference.trim() : '';
  const notes = typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 300) : undefined;

  if (!VALID_ACCOUNTS.includes(accountType as AccountType)) {
    return { ok: false, error: 'Select account type: Cracked, Premium, or Bedrock.' };
  }
  const userCheck = validatePlayerUsernameForType(playerName, accountType as AccountType);
  if (!userCheck.ok) {
    return userCheck;
  }
  if (!playerVerified) {
    return { ok: false, error: 'Please verify your in-game username before paying.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { ok: false, error: 'Enter a valid email address for your receipt.' };
  }
  if (!VALID_PAYMENTS.includes(paymentMethod as PaymentMethod)) {
    return { ok: false, error: 'Select a valid bank or payment method.' };
  }
  if (paymentMethod === 'other_bank' && (rawSourceBank.length < 2 || rawSourceBank.length > 60)) {
    return { ok: false, error: 'Please enter the bank name you are transferring from (2–60 characters).' };
  }
  if (paymentReference.length < 4 || paymentReference.length > 64) {
    return { ok: false, error: 'Enter your payment reference or transaction ID (4–64 characters).' };
  }
  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    return { ok: false, error: 'Cart must contain at least one item.' };
  }

  const defaultBankNames: Record<string, string> = {
    aba: 'ABA Bank',
    acleda: 'ACLEDA Bank',
    wing: 'Wing Bank',
    bakong_khqr: 'Bakong / KHQR',
    aba_khqr: 'ABA Bank',
    bank_transfer: 'Bank Transfer',
  };
  const sourceBank =
    paymentMethod === 'other_bank'
      ? rawSourceBank.slice(0, 60)
      : (rawSourceBank || defaultBankNames[paymentMethod] || paymentMethod).slice(0, 60);

  return {
    ok: true,
    data: {
      playerName: userCheck.normalized,
      accountType: accountType as AccountType,
      playerVerified: true,
      targetServer: VALID_KEYS[0],
      contactEmail,
      paymentMethod: paymentMethod as PaymentMethod,
      sourceBank,
      paymentReference,
      items: obj.items as Array<{ itemId: string; quantity: number }>,
      notes,
    },
  };
}

export function validateNewsInput(input: unknown): {
  ok: true;
  data: Omit<NewsArticle, 'id' | 'publishedAt'>;
} | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid news article payload.' };
  }
  const obj = input as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const server = typeof obj.server === 'string' ? obj.server.trim() : 'CLUBKHMER';
  const category = typeof obj.category === 'string' ? obj.category.trim() : '';
  const author = typeof obj.author === 'string' ? obj.author.trim() : '';
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const content = typeof obj.content === 'string' ? obj.content.trim() : '';
  const pinned = Boolean(obj.pinned);
  const published = obj.published === undefined ? true : Boolean(obj.published);

  if (title.length < 5 || title.length > 140) {
    return { ok: false, error: 'Title must be between 5 and 140 characters.' };
  }
  if (!VALID_SCOPES.includes(server as ServerScope)) {
    return { ok: false, error: 'Server must be CLUBKHMER.' };
  }
  if (category.length < 2 || category.length > 40) {
    return { ok: false, error: 'Category must be between 2 and 40 characters.' };
  }
  if (summary.length < 10 || summary.length > 280) {
    return { ok: false, error: 'Summary must be between 10 and 280 characters.' };
  }
  if (content.length < 15 || content.length > 8000) {
    return { ok: false, error: 'Article content must be between 15 and 8000 characters.' };
  }

  return {
    ok: true,
    data: {
      title,
      server: server as ServerScope,
      category,
      author: author || 'CLUBKHMER Staff',
      pinned,
      published,
      summary,
      content,
    },
  };
}

export function validateAdminUsername(username: string): boolean {
  return /^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim());
}

export function validateAdminRole(role: string): role is AdminRole {
  return VALID_ROLES.includes(role as AdminRole);
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password is too long.';
  }
  return null;
}

export function canRemoveOrDeactivateAdmin(
  admins: StoredAdmin[],
  targetId: string,
  actorId: string
): { ok: true } | { ok: false; error: string } {
  if (targetId === actorId) {
    return { ok: false, error: 'You cannot delete or disable your own active admin account.' };
  }
  const target = admins.find((a) => a.id === targetId);
  if (!target) {
    return { ok: false, error: 'Admin account not found.' };
  }
  if (target.role === 'owner' && target.active) {
    const activeOwners = admins.filter((a) => a.role === 'owner' && a.active);
    if (activeOwners.length <= 1) {
      return { ok: false, error: 'At least one active owner account must remain.' };
    }
  }
  return { ok: true };
}

export function generateOrderId(existingCount: number, now = new Date()): string {
  const year = now.getFullYear();
  const seq = String(1001 + existingCount).padStart(4, '0');
  const suffix = Math.floor((now.getTime() % 900) + 100);
  return `CK-${year}-${seq}-${suffix}`;
}
