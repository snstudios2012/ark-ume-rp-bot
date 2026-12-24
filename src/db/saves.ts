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
  created_at: string;
  updated_at: string;
}

const MAX_SLOTS = 3;
const MAX_NAME_LENGTH = 32;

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
      `SELECT save_id, guild_id, user_id, slot_number, name, is_active,
              evo_coins, primal_essence, streak, created_at, updated_at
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
    .prepare(
      `SELECT save_id, guild_id, user_id, slot_number, name, is_active,
              evo_coins, primal_essence, streak, created_at, updated_at
       FROM saves
       WHERE save_id = ?1`
    )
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

  await db
    .prepare(
      `DELETE FROM saves WHERE save_id = ?1 AND guild_id = ?2 AND user_id = ?3`
    )
    .bind(saveId, guildId, userId)
    .run();

  if (target.is_active === 1) {
    const remaining = await getSaves(db, guildId, userId);
    if (remaining.length > 0) {
      await switchActiveSave(db, guildId, userId, remaining[0].save_id);
    }
  }
}
