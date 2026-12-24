-- Migration 0009: Phase 7 Death Counter and Master Zoologist Tracker

ALTER TABLE saves ADD COLUMN death_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS zoologist_tames (
  save_id TEXT NOT NULL,
  creature_name TEXT NOT NULL,
  tamed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (save_id, creature_name)
);
