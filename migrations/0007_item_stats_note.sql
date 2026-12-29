-- Add optional stats_note column to items for extra details (e.g. armor, durability, damage)
ALTER TABLE items ADD COLUMN stats_note TEXT;
