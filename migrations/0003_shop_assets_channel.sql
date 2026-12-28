-- Add optional per-shop assets channel ID to shops table
ALTER TABLE shops ADD COLUMN assets_channel_id TEXT;
