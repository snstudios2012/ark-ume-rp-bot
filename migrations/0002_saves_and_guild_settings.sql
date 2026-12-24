-- Migration 0002: Multi-guild 3-slot saves & guild_settings for RP Admin role

CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  rp_admin_role_id TEXT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Recreate saves table with guild_id, user_id, name, is_active, streak
CREATE TABLE IF NOT EXISTS saves_new (
  save_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  slot_number INTEGER NOT NULL CHECK (slot_number BETWEEN 1 AND 3),
  name TEXT NOT NULL DEFAULT 'Survivor',
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  evo_coins INTEGER NOT NULL DEFAULT 0,
  primal_essence INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (guild_id, user_id, slot_number)
);

INSERT OR IGNORE INTO saves_new (
  save_id, guild_id, user_id, slot_number, name, is_active,
  evo_coins, primal_essence, streak, created_at, updated_at
)
SELECT
  s.save_id,
  'global',
  s.discord_user_id,
  s.slot_number,
  s.slot_name,
  CASE WHEN p.active_save_id = s.save_id THEN 1 ELSE 0 END,
  s.evo_coins,
  s.primal_essence,
  s.day_streak,
  s.created_at,
  s.updated_at
FROM saves s
LEFT JOIN players p ON p.discord_user_id = s.discord_user_id;

DROP TABLE IF EXISTS saves;
ALTER TABLE saves_new RENAME TO saves;

CREATE INDEX IF NOT EXISTS idx_saves_guild_user ON saves(guild_id, user_id);
