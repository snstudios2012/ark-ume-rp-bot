export interface PlayerSave {
  save_id: string;
  discord_user_id: string;
  slot_number: number;
  slot_name: string;
  evo_coins: number;
  primal_essence: number;
  day_streak: number;
}

export async function getOrCreateActiveSave(
  db: D1Database,
  discordUserId: string
): Promise<PlayerSave> {
  const existing = await db
    .prepare(
      `SELECT s.save_id, s.discord_user_id, s.slot_number, s.slot_name,
              s.evo_coins, s.primal_essence, s.day_streak
       FROM players p
       JOIN saves s ON p.active_save_id = s.save_id
       WHERE p.discord_user_id = ?1`
    )
    .bind(discordUserId)
    .first<PlayerSave>();

  if (existing) {
    return existing;
  }

  const saveId = crypto.randomUUID();
  const defaultSave: PlayerSave = {
    save_id: saveId,
    discord_user_id: discordUserId,
    slot_number: 1,
    slot_name: 'Survivor',
    evo_coins: 0,
    primal_essence: 0,
    day_streak: 0,
  };

  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO players (discord_user_id, active_save_id)
         VALUES (?1, ?2)`
      )
      .bind(discordUserId, saveId),
    db
      .prepare(
        `INSERT OR IGNORE INTO saves (save_id, discord_user_id, slot_number, slot_name)
         VALUES (?1, ?2, 1, 'Survivor')`
      )
      .bind(saveId, discordUserId),
    db
      .prepare(
        `UPDATE players
         SET active_save_id = COALESCE(active_save_id, ?2),
             updated_at = datetime('now')
         WHERE discord_user_id = ?1`
      )
      .bind(discordUserId, saveId),
  ]);

  const created = await db
    .prepare(
      `SELECT s.save_id, s.discord_user_id, s.slot_number, s.slot_name,
              s.evo_coins, s.primal_essence, s.day_streak
       FROM players p
       JOIN saves s ON p.active_save_id = s.save_id
       WHERE p.discord_user_id = ?1`
    )
    .bind(discordUserId)
    .first<PlayerSave>();

  return created ?? defaultSave;
}
