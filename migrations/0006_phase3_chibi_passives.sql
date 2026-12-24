-- Migration 0006: Phase 3 Chibi Passives consumable counters (Streak Shields & Free Rerolls)

ALTER TABLE saves ADD COLUMN streak_shields_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saves ADD COLUMN free_rerolls_used INTEGER NOT NULL DEFAULT 0;
