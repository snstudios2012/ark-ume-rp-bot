export async function consumeInventoryCard(
  db: D1Database,
  saveId: string,
  cardName: string
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE inventory_cards
       SET quantity = quantity - 1,
           updated_at = datetime('now')
       WHERE save_id = ?1 AND card_name = ?2 AND quantity > 0`
    )
    .bind(saveId, cardName)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function grantOrShatterLicense(
  db: D1Database,
  saveId: string,
  licenseType: 'tame' | 'chibi',
  itemId: string,
  shatterEssence: number
): Promise<{ unlocked: boolean; essenceGained: number }> {
  const existing = await db
    .prepare(
      `SELECT item_id FROM licenses
       WHERE save_id = ?1 AND license_type = ?2 AND item_id = ?3`
    )
    .bind(saveId, licenseType, itemId)
    .first<{ item_id: string }>();

  if (existing) {
    await db
      .prepare(
        `UPDATE saves
         SET primal_essence = primal_essence + ?1,
             updated_at = datetime('now')
         WHERE save_id = ?2`
      )
      .bind(shatterEssence, saveId)
      .run();
    return { unlocked: false, essenceGained: shatterEssence };
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO licenses (save_id, license_type, item_id)
       VALUES (?1, ?2, ?3)`
    )
    .bind(saveId, licenseType, itemId)
    .run();
  return { unlocked: true, essenceGained: 0 };
}
