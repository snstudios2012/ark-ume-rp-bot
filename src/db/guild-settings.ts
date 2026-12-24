export interface GuildSettings {
  guild_id: string;
  rp_admin_role_id: string | null;
  daily_reset_hour_utc: number;
  daily_reset_minute_utc: number;
}

export async function getGuildSettings(
  db: D1Database,
  guildId: string
): Promise<GuildSettings> {
  try {
    const row = await db
      .prepare(
        `SELECT guild_id, rp_admin_role_id, daily_reset_hour_utc, daily_reset_minute_utc
         FROM guild_settings
         WHERE guild_id = ?1`
      )
      .bind(guildId)
      .first<GuildSettings>();

    if (row) {
      return row;
    }
  } catch (err) {
    console.error('Failed to read guild_settings:', err);
  }

  return {
    guild_id: guildId,
    rp_admin_role_id: null,
    daily_reset_hour_utc: 0,
    daily_reset_minute_utc: 0,
  };
}

export async function setGuildDailyResetTime(
  db: D1Database,
  guildId: string,
  hourUtc: number,
  minuteUtc: number
): Promise<void> {
  if (
    !Number.isInteger(hourUtc) ||
    hourUtc < 0 ||
    hourUtc > 23 ||
    !Number.isInteger(minuteUtc) ||
    minuteUtc < 0 ||
    minuteUtc > 59
  ) {
    throw new Error('Reset time must be a valid 24-hour HH:MM time (00:00–23:59).');
  }

  await db
    .prepare(
      `INSERT INTO guild_settings (guild_id, daily_reset_hour_utc, daily_reset_minute_utc, updated_at)
       VALUES (?1, ?2, ?3, datetime('now'))
       ON CONFLICT(guild_id)
       DO UPDATE SET daily_reset_hour_utc = excluded.daily_reset_hour_utc,
                     daily_reset_minute_utc = excluded.daily_reset_minute_utc,
                     updated_at = datetime('now')`
    )
    .bind(guildId, hourUtc, minuteUtc)
    .run();
}
