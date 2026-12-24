-- Migration 0003: Phase 1 onboarding, difficulty/quality, starter kit, draft roll, and licenses

ALTER TABLE saves ADD COLUMN difficulty_value REAL NULL;
ALTER TABLE saves ADD COLUMN starter_kit_state TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE saves ADD COLUMN starter_kit_map_id TEXT NULL;
ALTER TABLE saves ADD COLUMN starter_kit_rerolls_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saves ADD COLUMN starter_kit_tame_id TEXT NULL;
ALTER TABLE saves ADD COLUMN starter_draft_completed INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS licenses (
  save_id TEXT NOT NULL,
  license_type TEXT NOT NULL CHECK (license_type IN ('tame', 'chibi')),
  item_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (save_id, license_type, item_id)
);

CREATE TABLE IF NOT EXISTS starter_draft_rolls (
  save_id TEXT PRIMARY KEY,
  option_ids_json TEXT NOT NULL,
  picked_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
