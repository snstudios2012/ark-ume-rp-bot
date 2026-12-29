-- Temporary staged CSV import drafts for Supply Crate V1
CREATE TABLE IF NOT EXISTS import_drafts (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  duplicate_mode TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_import_drafts_expires ON import_drafts (expires_at);
