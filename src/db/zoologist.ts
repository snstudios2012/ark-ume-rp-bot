export async function getZoologistTamedSet(
  db: D1Database,
  saveId: string
): Promise<Set<string>> {
  const result = await db
    .prepare(`SELECT creature_name FROM zoologist_tames WHERE save_id = ?1`)
    .bind(saveId)
    .all<{ creature_name: string }>();

  return new Set((result.results ?? []).map((r) => r.creature_name));
}

export async function toggleZoologistTame(
  db: D1Database,
  saveId: string,
  creatureName: string
): Promise<boolean> {
  const existing = await db
    .prepare(
      `SELECT creature_name FROM zoologist_tames
       WHERE save_id = ?1 AND creature_name = ?2`
    )
    .bind(saveId, creatureName)
    .first<{ creature_name: string }>();

  if (existing) {
    await db
      .prepare(
        `DELETE FROM zoologist_tames WHERE save_id = ?1 AND creature_name = ?2`
      )
      .bind(saveId, creatureName)
      .run();
    return false;
  }

  await db
    .prepare(
      `INSERT INTO zoologist_tames (save_id, creature_name) VALUES (?1, ?2)`
    )
    .bind(saveId, creatureName)
    .run();
  return true;
}
