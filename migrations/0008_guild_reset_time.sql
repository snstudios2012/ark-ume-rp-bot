-- Migration 0008: Server-configurable daily reset time (default 00:00 UTC)

ALTER TABLE guild_settings ADD COLUMN daily_reset_hour_utc INTEGER NOT NULL DEFAULT 0;
ALTER TABLE guild_settings ADD COLUMN daily_reset_minute_utc INTEGER NOT NULL DEFAULT 0;
