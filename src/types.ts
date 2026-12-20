export type ServerScope = 'CLUBKHMER' | 'ALL';
export type ServerKey = 'CLUBKHMER';
export type AccountType = 'cracked' | 'premium' | 'bedrock';

export interface GameMode {
  id: string;
  name: string;
  category: string;
  version: string;
  maxPlayers: number;
  basePlayers: number;
  onlinePlayers?: number;
  description: string;
}

export interface ServerRule {
  id: string;
  category: string;
  title: string;
  detail: string;
  severity: string;
}

export interface ActivePlayer {
  username: string;
  rank: string;
  mode: string;
  sessionMinutes: number;
  pingMs: number;
}

export interface ServerRecord {
  id: string;
  slug: ServerKey;
  name: ServerKey;
  tagline: string;
  address: string;
  bedrockPort: number;
  version: string;
  region: string;
  status: 'online' | 'maintenance' | 'offline';
  baseOnline: number;
  maxPlayers: number;
  onlinePlayers?: number;
  pingMs: number;
  uptimePercent: number;
  discordUrl: string;
  description: string;
  motd?: string;
  realtimeSource?: 'live_ip' | 'offline' | 'maintenance';
  gameModes: GameMode[];
  rules: ServerRule[];
  rulesNote?: string;
  rulesWarning?: string;
  activePlayers: ActivePlayer[];
}

export interface ServersApiResponse {
  totalOnline: number;
  totalMax: number;
  servers: ServerRecord[];
}

export interface NewsArticle {
  id: string;
  title: string;
  server: ServerScope;
  category: string;
  author: string;
  publishedAt: string;
  pinned: boolean;
  published: boolean;
  summary: string;
  content: string;
}

export interface StoreItem {
  id: string;
  name: string;
  server: ServerScope;
  category: string;
  priceUsd: number;
  currency: string;
  description: string;
  perks: string[];
  inStock: boolean;
  featured: boolean;
  badge?: string;
  deliveryNote: string;
}

export interface CartEntry {
  item: StoreItem;
  quantity: number;
}

export type PaymentMethod =
  | 'aba'
  | 'acleda'
  | 'wing'
  | 'bakong_khqr'
  | 'other_bank'
  | 'aba_khqr'
  | 'bank_transfer';
export type OrderStatus = 'pending_verification' | 'completed' | 'refunded';

export interface OrderLineItem {
  itemId: string;
  name: string;
  server: ServerScope;
  unitPriceUsd: number;
  quantity: number;
  lineTotalUsd: number;
}

export interface StoreOrder {
  id: string;
  playerName: string;
  accountType: AccountType;
  playerVerified: boolean;
  targetServer: ServerKey;
  contactEmail: string;
  paymentMethod: PaymentMethod;
  sourceBank?: string;
  paymentReference: string;
  items: OrderLineItem[];
  totalUsd: number;
  totalKhr: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface PaymentConfig {
  abaReceiver: string;
  wingReceiver: string;
  bankReceiver: string;
  khrRate: number;
}

export interface StoreApiResponse {
  comingSoon: boolean;
  reason?: string;
  items: StoreItem[];
  paymentConfig: PaymentConfig;
}

export type AdminRole = 'owner' | 'editor' | 'moderator';

export interface PublicAdmin {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  envOverrideActive: boolean;
  adminCount: number;
}

export interface StoreFileResponse {
  filePath: string;
  raw: string;
  example: string;
  comingSoon: boolean;
  reason?: string;
  itemCount: number;
}
