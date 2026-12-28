import { nowEpoch } from '../config';

export interface GuildSettingsRow {
  guild_id: string;
  assets_channel_id: string | null;
  last_active_at: number;
}

export async function getGuildSettings(
  db: D1Database,
  guildId: string,
): Promise<GuildSettingsRow | null> {
  return db
    .prepare(
      'SELECT guild_id, assets_channel_id, last_active_at FROM guild_settings WHERE guild_id = ?',
    )
    .bind(guildId)
    .first<GuildSettingsRow>();
}

export async function upsertAssetsChannel(
  db: D1Database,
  guildId: string,
  assetsChannelId: string,
): Promise<void> {
  const now = nowEpoch();
  await db
    .prepare(
      `INSERT INTO guild_settings (guild_id, assets_channel_id, last_active_at)
       VALUES (?, ?, ?)
       ON CONFLICT (guild_id) DO UPDATE SET
         assets_channel_id = excluded.assets_channel_id,
         last_active_at = excluded.last_active_at`,
    )
    .bind(guildId, assetsChannelId, now)
    .run();
}
