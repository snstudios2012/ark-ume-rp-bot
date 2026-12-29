-- Add optional quality_label column to items for custom quality names (e.g. Mastercraft, Journeyman)
ALTER TABLE items ADD COLUMN quality_label TEXT;
