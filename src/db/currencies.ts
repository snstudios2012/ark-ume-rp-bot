import { nowEpoch } from '../config';

export interface GuildCurrencyRow {
  guild_id: string;
  name: string;
  created_at: number;
}

export async function listGuildCurrencies(
  db: D1Database,
  guildId: string,
): Promise<string[]> {
  const res = await db
    .prepare('SELECT name FROM guild_currencies WHERE guild_id = ? ORDER BY name ASC')
    .bind(guildId)
    .all<{ name: string }>();
  return res.results.map((r) => r.name);
}

export async function addGuildCurrency(
  db: D1Database,
  guildId: string,
  name: string,
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await db
    .prepare(
      `INSERT INTO guild_currencies (guild_id, name, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (guild_id, name) DO NOTHING`,
    )
    .bind(guildId, trimmed, nowEpoch())
    .run();
}

export async function removeGuildCurrency(
  db: D1Database,
  guildId: string,
  name: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM guild_currencies WHERE guild_id = ? AND name = ?')
    .bind(guildId, name)
    .run();
}

export async function renameGuildCurrency(
  db: D1Database,
  guildId: string,
  oldName: string,
  newName: string,
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed || trimmed === oldName) return;
  await db
    .prepare(
      'UPDATE guild_currencies SET name = ? WHERE guild_id = ? AND name = ?',
    )
    .bind(trimmed, guildId, oldName)
    .run();
}
