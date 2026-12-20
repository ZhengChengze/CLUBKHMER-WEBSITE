-- CLUBKHMER Cloudflare D1 Schema (SQLite)

CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  address TEXT NOT NULL,
  bedrock_port INTEGER NOT NULL DEFAULT 19132,
  version TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'Singapore',
  status TEXT NOT NULL DEFAULT 'online',
  base_online INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 0,
  ping_ms INTEGER NOT NULL DEFAULT 0,
  uptime_percent REAL NOT NULL DEFAULT 100,
  discord_url TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rules_json TEXT NOT NULL DEFAULT '[]',
  rules_note TEXT NOT NULL DEFAULT '',
  rules_warning TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_modes (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL DEFAULT 'clubkhmer',
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  version TEXT NOT NULL,
  max_players INTEGER NOT NULL DEFAULT 100,
  base_players INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  server TEXT NOT NULL DEFAULT 'CLUBKHMER',
  category TEXT NOT NULL,
  author TEXT NOT NULL,
  published_at TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  summary TEXT NOT NULL,
  content TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_catalog (
  id TEXT PRIMARY KEY,
  raw_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  player_name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  player_verified INTEGER NOT NULL DEFAULT 0,
  target_server TEXT NOT NULL DEFAULT 'CLUBKHMER',
  contact_email TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  payment_reference TEXT NOT NULL,
  items_json TEXT NOT NULL,
  total_usd REAL NOT NULL,
  total_khr INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_verification',
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_modes_server ON game_modes(server_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_news_published ON news(published, pinned, published_at);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_admin ON admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON admin_sessions(expires_at);

-- Seed single CLUBKHMER server with official 6 rules (empty game modes, news, store, orders, admins)
INSERT OR IGNORE INTO servers (
  id, slug, name, tagline, address, bedrock_port, version, region, status,
  base_online, max_players, ping_ms, uptime_percent, discord_url, description,
  rules_json, rules_note, rules_warning, updated_at
) VALUES (
  'clubkhmer',
  'CLUBKHMER',
  'CLUBKHMER',
  'Official CLUBKHMER Minecraft community server.',
  'play.clubkhmer.net',
  19132,
  '1.20.4 – 1.21.4',
  'Singapore',
  'online',
  0,
  0,
  0,
  100,
  '',
  'Java & Bedrock crossplay offline-mode server. Cracked accounts register in-game; Premium Java and Bedrock accounts join without login.',
  '[{"id":"ck-r1","category":"Community","title":"Respect Everyone","detail":"To keep our community good, please respect each other, respect everyone''s privacy, and don''t scam anyone.","severity":"Kick / Ban"},{"id":"ck-r2","category":"Chat","title":"No Hate Speech","detail":"Chatting is free for everyone, but inappropriate or degrading words are prohibited.","severity":"Mute / Ban"},{"id":"ck-r3","category":"Behavior","title":"No Conflicting","detail":"Disrupting others and messing with the server are not allowed here.","severity":"Kick / Ban"},{"id":"ck-r4","category":"Chat","title":"No Spamming","detail":"Do not make anything spamming here.","severity":"Mute / Kick"},{"id":"ck-r5","category":"Promotion","title":"No Advertising","detail":"Advertising or promoting is not allowed if it is not related to ClubKhmer.","severity":"Mute / Ban"},{"id":"ck-r6","category":"Fair Play","title":"No Cheating","detail":"Doing anything involving cheating is not allowed.","severity":"Ban"}]',
  'We reserve the right to modify these rules at any time with or without announcing you.',
  'Breaking the rules results in kicking, temporary banning or permanent banning.',
  datetime('now')
);

INSERT OR IGNORE INTO store_catalog (id, raw_json, updated_at)
VALUES ('main', '[]', datetime('now'));
