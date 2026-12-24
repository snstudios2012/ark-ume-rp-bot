export interface InventoryCardRow {
  card_name: string;
  quantity: number;
}

export async function getInventoryCards(
  db: D1Database,
  saveId: string
): Promise<InventoryCardRow[]> {
  const result = await db
    .prepare(
      `SELECT card_name, quantity
       FROM inventory_cards
       WHERE save_id = ?1 AND quantity > 0
       ORDER BY card_name ASC`
    )
    .bind(saveId)
    .all<InventoryCardRow>();

  return result.results ?? [];
}

export async function getOwnedLicenseIds(
  db: D1Database,
  saveId: string,
  licenseType: 'tame' | 'chibi'
): Promise<string[]> {
  const result = await db
    .prepare(
      `SELECT item_id
       FROM licenses
       WHERE save_id = ?1 AND license_type = ?2
       ORDER BY item_id ASC`
    )
    .bind(saveId, licenseType)
    .all<{ item_id: string }>();

  return (result.results ?? []).map((r) => r.item_id);
}
