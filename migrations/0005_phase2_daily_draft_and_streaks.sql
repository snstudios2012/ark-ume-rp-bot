-- Migration 0005: Phase 2 streaks, daily roll tracking, and daily draft rolls

ALTER TABLE saves ADD COLUMN max_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saves ADD COLUMN last_daily_roll_date TEXT NULL;

CREATE TABLE IF NOT EXISTS daily_draft_rolls (
  save_id TEXT PRIMARY KEY,
  roll_date TEXT NOT NULL,
  tame_option_ids_json TEXT NOT NULL,
  chibi_option_ids_json TEXT NOT NULL,
  tame_picked_ids_json TEXT NOT NULL DEFAULT '[]',
  chibi_picked_ids_json TEXT NOT NULL DEFAULT '[]',
  completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
