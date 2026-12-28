-- Add Admin-managed server-wide currencies table for Supply Crate V1
CREATE TABLE IF NOT EXISTS guild_currencies (
  guild_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (guild_id, name)
);
