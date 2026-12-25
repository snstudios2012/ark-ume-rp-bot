-- Migration 0010: Multiple RP Admin Roles, Reroll Recharge, and Trade Hub

CREATE TABLE IF NOT EXISTS guild_admin_roles (
  guild_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (guild_id, role_id)
);

ALTER TABLE saves ADD COLUMN last_reroll_recharge_at TEXT NULL;

CREATE TABLE IF NOT EXISTS trade_listings (
  listing_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  seller_user_id TEXT NOT NULL,
  seller_save_id TEXT NOT NULL,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('for_sale', 'looking_for')),
  item_summary TEXT NOT NULL,
  price_coins INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_trade_listings_guild_status ON trade_listings(guild_id, status);

CREATE TABLE IF NOT EXISTS direct_trades (
  trade_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  from_user_id TEXT NOT NULL,
  from_save_id TEXT NOT NULL,
  to_user_id TEXT NOT NULL,
  offer_coins INTEGER NOT NULL DEFAULT 0,
  offer_card_name TEXT NULL,
  request_coins INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_direct_trades_guild_users ON direct_trades(guild_id, to_user_id, from_user_id, status);
