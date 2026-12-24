export async function unlockLicenses(
  db: D1Database,
  saveId: string,
  licenseType: 'tame' | 'chibi',
  itemIds: string[]
): Promise<void> {
  if (itemIds.length === 0) {
    return;
  }
  const statements = itemIds.map((itemId) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO licenses (save_id, license_type, item_id)
         VALUES (?1, ?2, ?3)`
      )
      .bind(saveId, licenseType, itemId)
  );
  await db.batch(statements);
}

export async function getOwnedChibiIds(
  db: D1Database,
  saveId: string
): Promise<string[]> {
  const result = await db
    .prepare(
      `SELECT item_id FROM licenses WHERE save_id = ?1 AND license_type = 'chibi'`
    )
    .bind(saveId)
    .all<{ item_id: string }>();

  return (result.results ?? []).map((r) => r.item_id);
}

export async function getStarterDraftRoll(
  db: D1Database,
  saveId: string
): Promise<{ optionIds: string[]; pickedIds: string[] } | null> {
  const row = await db
    .prepare(
      `SELECT option_ids_json, picked_ids_json FROM starter_draft_rolls WHERE save_id = ?1`
    )
    .bind(saveId)
    .first<{ option_ids_json: string; picked_ids_json: string }>();

  if (!row) {
    return null;
  }

  return {
    optionIds: JSON.parse(row.option_ids_json) as string[],
    pickedIds: JSON.parse(row.picked_ids_json) as string[],
  };
}

export async function saveStarterDraftRoll(
  db: D1Database,
  saveId: string,
  optionIds: string[]
): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO starter_draft_rolls (save_id, option_ids_json, picked_ids_json)
       VALUES (?1, ?2, '[]')`
    )
    .bind(saveId, JSON.stringify(optionIds))
    .run();
}

export async function completeStarterDraftRoll(
  db: D1Database,
  saveId: string,
  pickedIds: string[]
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `UPDATE starter_draft_rolls SET picked_ids_json = ?2 WHERE save_id = ?1`
      )
      .bind(saveId, JSON.stringify(pickedIds)),
    db
      .prepare(
        `UPDATE saves SET starter_draft_completed = 1, updated_at = datetime('now')
         WHERE save_id = ?1`
      )
      .bind(saveId),
    ...pickedIds.map((itemId) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO licenses (save_id, license_type, item_id)
           VALUES (?1, 'tame', ?2)`
        )
        .bind(saveId, itemId)
    ),
  ]);
}
