-- Supply Crate V1 — Full Schema Migration (idempotent)
-- Because 0001_init.sql was already marked applied by the archived RP bot in ark-rp-db,
-- this migration ensures all Supply Crate V1 tables exist cleanly (including banner_url).

DROP TABLE IF EXISTS guild_settings;

CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  assets_channel_id TEXT,
  last_active_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  name TEXT NOT NULL,
  order_prefix TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('role', 'player')),
  owner_id TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'in_game_fee',
  delivery_type TEXT NOT NULL DEFAULT 'ticket_channel',
  catalog_channel_id TEXT NOT NULL,
  orders_category_id TEXT NOT NULL,
  logs_channel_id TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  default_stack_mode TEXT NOT NULL DEFAULT 'highest_only' CHECK (default_stack_mode IN ('highest_only', 'multiplicative')),
  max_open_tickets_per_buyer INTEGER NOT NULL DEFAULT 1,
  max_lines_per_ticket INTEGER NOT NULL DEFAULT 10,
  max_qty_per_line INTEGER NOT NULL DEFAULT 10,
  override_wait_hours INTEGER NOT NULL DEFAULT 24,
  draft_reminder_hours INTEGER NOT NULL DEFAULT 12,
  banner_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (guild_id, order_prefix)
);
CREATE INDEX IF NOT EXISTS idx_shops_guild ON shops (guild_id, is_active);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  catalog_message_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);
CREATE INDEX IF NOT EXISTS idx_categories_shop ON categories (guild_id, shop_id, is_active, sort_order);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  name TEXT NOT NULL,
  quality_mode TEXT NOT NULL DEFAULT 'single' CHECK (quality_mode IN ('single', 'dual')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_stock', 'discontinued')),
  mats_prim_json TEXT NOT NULL DEFAULT '{}',
  fees_prim_json TEXT NOT NULL DEFAULT '{}',
  mats_hq_json TEXT,
  fees_hq_json TEXT,
  image_url TEXT,
  asset_channel_id TEXT,
  asset_message_id TEXT,
  stock_qty INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (guild_id, shop_id, item_key),
  FOREIGN KEY (shop_id) REFERENCES shops(id),
  FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE INDEX IF NOT EXISTS idx_items_category ON items (guild_id, shop_id, category_id, status);

CREATE TABLE IF NOT EXISTS bundles (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  bundle_key TEXT NOT NULL,
  name TEXT NOT NULL,
  quality_mode TEXT NOT NULL DEFAULT 'single' CHECK (quality_mode IN ('single', 'dual')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_stock', 'discontinued')),
  fee_rule TEXT NOT NULL DEFAULT 'sum' CHECK (fee_rule IN ('sum', 'fixed', 'percent_off')),
  fixed_fees_json TEXT,
  percent_off REAL,
  image_url TEXT,
  asset_channel_id TEXT,
  asset_message_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (guild_id, shop_id, bundle_key),
  FOREIGN KEY (shop_id) REFERENCES shops(id),
  FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE INDEX IF NOT EXISTS idx_bundles_category ON bundles (guild_id, shop_id, category_id, status);

CREATE TABLE IF NOT EXISTS bundle_items (
  bundle_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (bundle_id, item_id),
  FOREIGN KEY (bundle_id) REFERENCES bundles(id),
  FOREIGN KEY (item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  discount_percent REAL NOT NULL CHECK (discount_percent >= 0 AND discount_percent <= 100),
  discount_target TEXT NOT NULL CHECK (discount_target IN ('fees_only', 'mats_only', 'both')),
  stack_mode TEXT NOT NULL CHECK (stack_mode IN ('highest_only', 'multiplicative')),
  scope TEXT NOT NULL CHECK (scope IN ('shop', 'category', 'item')),
  target_ids_json TEXT NOT NULL DEFAULT '[]',
  starts_at INTEGER,
  ends_at INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);
CREATE INDEX IF NOT EXISTS idx_events_shop ON events (guild_id, shop_id, is_active);

CREATE TABLE IF NOT EXISTS order_counters (
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  next_seq INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (guild_id, shop_id),
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  order_code TEXT NOT NULL,
  ticket_channel_id TEXT,
  order_card_message_id TEXT,
  buyer_id TEXT NOT NULL,
  ign TEXT,
  vault_no TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN (
      'draft',
      'awaiting_materials',
      'materials_submitted',
      'ready_for_pickup',
      'collected',
      'completed',
      'cancelled',
      'admin_closed'
    )
  ),
  claimed_by_id TEXT,
  edit_unlocked INTEGER NOT NULL DEFAULT 0,
  draft_reminder_sent_at INTEGER,
  last_activity_at INTEGER NOT NULL,
  opened_at INTEGER NOT NULL,
  submitted_at INTEGER,
  materials_submitted_at INTEGER,
  ready_at INTEGER,
  picked_up_at INTEGER,
  closed_at INTEGER,
  closed_by_id TEXT,
  close_type TEXT CHECK (close_type IN ('buyer_confirmed', 'owner_override', 'cancelled', 'admin_closed')),
  close_reason TEXT,
  pricing_snapshot_json TEXT,
  preview_pricing_hash TEXT,
  transcript_channel_id TEXT,
  transcript_message_id TEXT,
  transcript_url TEXT,
  UNIQUE (guild_id, order_code),
  FOREIGN KEY (shop_id) REFERENCES shops(id)
);
CREATE INDEX IF NOT EXISTS idx_orders_guild_shop_status ON orders (guild_id, shop_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_open ON orders (guild_id, shop_id, buyer_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_draft_reminder ON orders (status, draft_reminder_sent_at, last_activity_at);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('item', 'bundle')),
  ref_id TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  quality TEXT,
  qty INTEGER NOT NULL,
  mats_snapshot_json TEXT NOT NULL DEFAULT '{}',
  fees_snapshot_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (order_id) REFERENCES orders(id)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (guild_id, order_id);
