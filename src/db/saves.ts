export type StarterKitState = 'pending' | 'accepted' | 'denied' | 'completed';

export interface SaveSlot {
  save_id: string;
  guild_id: string;
  user_id: string;
  slot_number: number;
  name: string;
  is_active: number;
  evo_coins: number;
  primal_essence: number;
  streak: number;
  max_streak: number;
  last_daily_roll_date: string | null;
  streak_shields_used: number;
  free_rerolls_used: number;
  last_reroll_recharge_at: string | null;
  last_daily_pursuit_date: string | null;
  death_count: number;
  difficulty_value: number | null;
  starter_kit_state: StarterKitState;
  starter_kit_map_id: string | null;
  starter_kit_rerolls_used: number;
  starter_kit_tame_id: string | null;
  starter_draft_completed: number;
  created_at: string;
  updated_at: string;
}

const MAX_SLOTS = 3;
const MAX_NAME_LENGTH = 32;

const SAVE_COLUMNS = `
  save_id, guild_id, user_id, slot_number, name, is_active,
  evo_coins, primal_essence, streak, max_streak, last_daily_roll_date,
  streak_shields_used, free_rerolls_used, last_reroll_recharge_at,
  last_daily_pursuit_date, death_count,
  difficulty_value, starter_kit_state, starter_kit_map_id,
  starter_kit_rerolls_used, starter_kit_tame_id, starter_draft_completed,
  created_at, updated_at
`;

export function sanitizeSaveName(rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    throw new Error('Save name cannot be empty.');
  }
  return trimmed.slice(0, MAX_NAME_LENGTH);
}

export async function getSaves(
  db: D1Database,
  guildId: string,
  userId: string
): Promise<SaveSlot[]> {
  const result = await db
    .prepare(
      `SELECT ${SAVE_COLUMNS}
       FROM saves
       WHERE guild_id = ?1 AND user_id = ?2
       ORDER BY slot_number ASC`
    )
    .bind(guildId, userId)
    .all<SaveSlot>();

  return result.results ?? [];
}

export async function getOrCreateDefaultSave(
  db: D1Database,
  guildId: string,
  userId: string
): Promise<SaveSlot> {
  const saves = await getSaves(db, guildId, userId);
  const active = saves.find((s) => s.is_active === 1);
  if (active) {
    return active;
  }

  if (saves.length > 0) {
    const first = saves[0];
    await switchActiveSave(db, guildId, userId, first.save_id);
    return { ...first, is_active: 1 };
  }

  return createSave(db, guildId, userId, 1, 'Survivor');
}

export async function createSave(
  db: D1Database,
  guildId: string,
  userId: string,
  slotNumber: number,
  name: string
): Promise<SaveSlot> {
  if (slotNumber < 1 || slotNumber > MAX_SLOTS) {
    throw new Error(`Slot number must be between 1 and ${MAX_SLOTS}.`);
  }

  const existing = await getSaves(db, guildId, userId);
  if (existing.length >= MAX_SLOTS) {
    throw new Error(`Maximum of ${MAX_SLOTS} save slots reached.`);
  }
  if (existing.some((s) => s.slot_number === slotNumber)) {
    throw new Error(`Slot ${slotNumber} is already occupied.`);
  }

  const cleanName = sanitizeSaveName(name);
  const saveId = crypto.randomUUID();
  const isActive = existing.length === 0 ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO saves (save_id, guild_id, user_id, slot_number, name, is_active)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(saveId, guildId, userId, slotNumber, cleanName, isActive)
    .run();

  const created = await db
    .prepare(`SELECT ${SAVE_COLUMNS} FROM saves WHERE save_id = ?1`)
    .bind(saveId)
    .first<SaveSlot>();

  if (!created) {
    throw new Error('Failed to create save slot.');
  }
  return created;
}

export async function switchActiveSave(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string
): Promise<void> {
  const target = await db
    .prepare(
      `SELECT save_id FROM saves WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
    )
    .bind(saveId, guildId, userId)
    .first<{ save_id: string }>();

  if (!target) {
    throw new Error('Save slot not found.');
  }

  await db.batch([
    db
      .prepare(
        `UPDATE saves SET is_active = 0, updated_at = datetime('now')
         WHERE guild_id = ?1 AND user_id = ?2`
      )
      .bind(guildId, userId),
    db
      .prepare(
        `UPDATE saves SET is_active = 1, updated_at = datetime('now')
         WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
      )
      .bind(saveId, guildId, userId),
  ]);
}

export async function renameSave(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string,
  newName: string
): Promise<void> {
  const cleanName = sanitizeSaveName(newName);

  const result = await db
    .prepare(
      `UPDATE saves
       SET name = ?1, updated_at = datetime('now')
       WHERE save_id = ?2 AND guild_id = ?3 AND user_id = ?4`
    )
    .bind(cleanName, saveId, guildId, userId)
    .run();

  if (!result.meta.changes) {
    throw new Error('Save slot not found.');
  }
}

export async function deleteSave(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string
): Promise<void> {
  const target = await db
    .prepare(
      `SELECT save_id, is_active FROM saves
       WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
    )
    .bind(saveId, guildId, userId)
    .first<{ save_id: string; is_active: number }>();

  if (!target) {
    throw new Error('Save slot not found.');
  }

  await db.batch([
    db.prepare(`DELETE FROM licenses WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(`DELETE FROM starter_draft_rolls WHERE save_id = ?1`)
      .bind(saveId),
    db
      .prepare(`DELETE FROM daily_draft_rolls WHERE save_id = ?1`)
      .bind(saveId),
    db.prepare(`DELETE FROM code_vault WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(`DELETE FROM pursuit_completions WHERE save_id = ?1`)
      .bind(saveId),
    db.prepare(`DELETE FROM inventory_cards WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(
        `UPDATE trade_listings SET status = 'closed' WHERE seller_save_id = ?1 AND status = 'open'`
      )
      .bind(saveId),
    db
      .prepare(
        `UPDATE direct_trades SET status = 'cancelled' WHERE from_save_id = ?1 AND status = 'pending'`
      )
      .bind(saveId),
    db
      .prepare(
        `DELETE FROM saves WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
      )
      .bind(saveId, guildId, userId),
  ]);

  if (target.is_active === 1) {
    const remaining = await getSaves(db, guildId, userId);
    if (remaining.length > 0) {
      await switchActiveSave(db, guildId, userId, remaining[0].save_id);
    }
  }
}

export async function resetSave(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string
): Promise<void> {
  const target = await db
    .prepare(
      `SELECT save_id FROM saves WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
    )
    .bind(saveId, guildId, userId)
    .first<{ save_id: string }>();

  if (!target) {
    throw new Error('Save slot not found.');
  }

  await db.batch([
    db.prepare(`DELETE FROM licenses WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(`DELETE FROM starter_draft_rolls WHERE save_id = ?1`)
      .bind(saveId),
    db
      .prepare(`DELETE FROM daily_draft_rolls WHERE save_id = ?1`)
      .bind(saveId),
    db.prepare(`DELETE FROM code_vault WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(`DELETE FROM pursuit_completions WHERE save_id = ?1`)
      .bind(saveId),
    db.prepare(`DELETE FROM inventory_cards WHERE save_id = ?1`).bind(saveId),
    db
      .prepare(
        `UPDATE trade_listings SET status = 'closed' WHERE seller_save_id = ?1 AND status = 'open'`
      )
      .bind(saveId),
    db
      .prepare(
        `UPDATE direct_trades SET status = 'cancelled' WHERE from_save_id = ?1 AND status = 'pending'`
      )
      .bind(saveId),
    db
      .prepare(
        `UPDATE saves
         SET evo_coins = 0,
             primal_essence = 0,
             streak = 0,
             max_streak = 0,
             last_daily_roll_date = NULL,
             streak_shields_used = 0,
             free_rerolls_used = 0,
             last_reroll_recharge_at = NULL,
             last_daily_pursuit_date = NULL,
             death_count = 0,
             difficulty_value = NULL,
             starter_kit_state = 'pending',
             starter_kit_map_id = NULL,
             starter_kit_rerolls_used = 0,
             starter_kit_tame_id = NULL,
             starter_draft_completed = 0,
             updated_at = datetime('now')
         WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
      )
      .bind(saveId, guildId, userId),
  ]);
}

export async function setSaveDifficulty(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string,
  difficultyValue: number
): Promise<void> {
  if (!Number.isFinite(difficultyValue) || difficultyValue <= 0) {
    throw new Error('Difficulty value must be a positive number.');
  }

  await db
    .prepare(
      `UPDATE saves
       SET difficulty_value = ?1, updated_at = datetime('now')
       WHERE save_id = ?2 AND guild_id = ?3 AND user_id = ?4`
    )
    .bind(difficultyValue, saveId, guildId, userId)
    .run();
}

export async function updateStarterKit(
  db: D1Database,
  guildId: string,
  userId: string,
  saveId: string,
  updates: {
    state: StarterKitState;
    mapId?: string | null;
    rerollsUsed?: number;
    tameId?: string | null;
  }
): Promise<void> {
  await db
    .prepare(
      `UPDATE saves
       SET starter_kit_state = ?1,
           starter_kit_map_id = ?2,
           starter_kit_rerolls_used = ?3,
           starter_kit_tame_id = ?4,
           updated_at = datetime('now')
       WHERE save_id = ?5 AND guild_id = ?6 AND user_id = ?7`
    )
    .bind(
      updates.state,
      updates.mapId ?? null,
      updates.rerollsUsed ?? 0,
      updates.tameId ?? null,
      saveId,
      guildId,
      userId
    )
    .run();
}

export async function incrementDeathCount(
  db: D1Database,
  saveId: string,
  delta = 1
): Promise<void> {
  await db
    .prepare(
      `UPDATE saves
       SET death_count = MAX(0, death_count + ?1),
           updated_at = datetime('now')
       WHERE save_id = ?2`
    )
    .bind(delta, saveId)
    .run();
}
