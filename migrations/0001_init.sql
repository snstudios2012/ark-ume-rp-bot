-- Initial D1 schema for ARK: UME RP Discord bot
-- Supports up to 3 named save slots per player isolated by save_id

CREATE TABLE IF NOT EXISTS players (
  discord_user_id TEXT PRIMARY KEY,
  active_save_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saves (
  save_id TEXT PRIMARY KEY,
  discord_user_id TEXT NOT NULL,
  slot_number INTEGER NOT NULL CHECK (slot_number BETWEEN 1 AND 3),
  slot_name TEXT NOT NULL DEFAULT 'Survivor',
  evo_coins INTEGER NOT NULL DEFAULT 0,
  primal_essence INTEGER NOT NULL DEFAULT 0,
  day_streak INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (discord_user_id) REFERENCES players(discord_user_id) ON DELETE CASCADE,
  UNIQUE (discord_user_id, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_saves_user_id ON saves(discord_user_id);
