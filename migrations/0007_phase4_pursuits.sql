-- Migration 0007: Phase 4 Pursuits completions and inventory_cards for pursuit rewards

ALTER TABLE saves ADD COLUMN last_daily_pursuit_date TEXT NULL;

CREATE TABLE IF NOT EXISTS pursuit_completions (
  save_id TEXT NOT NULL,
  pursuit_key TEXT NOT NULL,
  pursuit_type TEXT NOT NULL CHECK (pursuit_type IN ('daily', 'weekly', 'regular')),
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (save_id, pursuit_key)
);

CREATE TABLE IF NOT EXISTS inventory_cards (
  save_id TEXT NOT NULL,
  card_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (save_id, card_name)
);
