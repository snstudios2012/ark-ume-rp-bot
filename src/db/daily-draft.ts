import { getChibiById } from '../game/daily-draft';
import { getChibiShatterEssence, getTameShatterEssence } from '../game/shatter';
import { getTameById } from '../game/starter-draft';

export interface DailyDraftRollRow {
  save_id: string;
  roll_date: string;
  tame_option_ids_json: string;
  chibi_option_ids_json: string;
  tame_picked_ids_json: string;
  chibi_picked_ids_json: string;
  completed: number;
}

export interface DailyDraftRollState {
  rollDate: string;
  tameOptionIds: string[];
  chibiOptionIds: string[];
  tamePickedIds: string[];
  chibiPickedIds: string[];
  completed: boolean;
}

export async function getDailyDraftRoll(
  db: D1Database,
  saveId: string,
  rollDate: string
): Promise<DailyDraftRollState | null> {
  const row = await db
    .prepare(
      `SELECT save_id, roll_date, tame_option_ids_json, chibi_option_ids_json,
              tame_picked_ids_json, chibi_picked_ids_json, completed
       FROM daily_draft_rolls
       WHERE save_id = ?1 AND roll_date = ?2`
    )
    .bind(saveId, rollDate)
    .first<DailyDraftRollRow>();

  if (!row) {
    return null;
  }

  return {
    rollDate: row.roll_date,
    tameOptionIds: JSON.parse(row.tame_option_ids_json) as string[],
    chibiOptionIds: JSON.parse(row.chibi_option_ids_json) as string[],
    tamePickedIds: JSON.parse(row.tame_picked_ids_json) as string[],
    chibiPickedIds: JSON.parse(row.chibi_picked_ids_json) as string[],
    completed: row.completed === 1,
  };
}

export async function saveDailyDraftRoll(
  db: D1Database,
  saveId: string,
  rollDate: string,
  tameOptionIds: string[],
  chibiOptionIds: string[]
): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO daily_draft_rolls
         (save_id, roll_date, tame_option_ids_json, chibi_option_ids_json,
          tame_picked_ids_json, chibi_picked_ids_json, completed)
       VALUES (?1, ?2, ?3, ?4, '[]', '[]', 0)`
    )
    .bind(
      saveId,
      rollDate,
      JSON.stringify(tameOptionIds),
      JSON.stringify(chibiOptionIds)
    )
    .run();
}

export interface PickLicensesResult {
  unlockedNames: string[];
  shattered: Array<{ name: string; essence: number }>;
  totalEssenceGained: number;
}

export async function claimDailyDraftPicks(
  db: D1Database,
  saveId: string,
  rollDate: string,
  licenseType: 'tame' | 'chibi',
  pickedIds: string[]
): Promise<PickLicensesResult> {
  const existingRows = await db
    .prepare(
      `SELECT item_id FROM licenses WHERE save_id = ?1 AND license_type = ?2`
    )
    .bind(saveId, licenseType)
    .all<{ item_id: string }>();

  const ownedSet = new Set((existingRows.results ?? []).map((r) => r.item_id));
  const unlockedNames: string[] = [];
  const shattered: Array<{ name: string; essence: number }> = [];
  let totalEssenceGained = 0;

  const statements: D1PreparedStatement[] = [];

  for (const id of pickedIds) {
    if (licenseType === 'tame') {
      const tame = getTameById(id);
      const name = tame?.name ?? id;
      if (ownedSet.has(id)) {
        const essence = getTameShatterEssence(tame?.rarity ?? 1);
        shattered.push({ name, essence });
        totalEssenceGained += essence;
      } else {
        ownedSet.add(id);
        unlockedNames.push(name);
        statements.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO licenses (save_id, license_type, item_id)
               VALUES (?1, 'tame', ?2)`
            )
            .bind(saveId, id)
        );
      }
    } else {
      const chibi = getChibiById(id);
      const name = chibi?.name ?? id;
      if (ownedSet.has(id)) {
        const essence = getChibiShatterEssence(chibi?.rarity ?? 'Common');
        shattered.push({ name, essence });
        totalEssenceGained += essence;
      } else {
        ownedSet.add(id);
        unlockedNames.push(name);
        statements.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO licenses (save_id, license_type, item_id)
               VALUES (?1, 'chibi', ?2)`
            )
            .bind(saveId, id)
        );
      }
    }
  }

  if (totalEssenceGained > 0) {
    statements.push(
      db
        .prepare(
          `UPDATE saves
           SET primal_essence = primal_essence + ?1,
               updated_at = datetime('now')
           WHERE save_id = ?2`
        )
        .bind(totalEssenceGained, saveId)
    );
  }

  const col =
    licenseType === 'tame' ? 'tame_picked_ids_json' : 'chibi_picked_ids_json';
  statements.push(
    db
      .prepare(
        `UPDATE daily_draft_rolls
         SET ${col} = ?1
         WHERE save_id = ?2 AND roll_date = ?3`
      )
      .bind(JSON.stringify(pickedIds), saveId, rollDate)
  );

  await db.batch(statements);

  const updated = await getDailyDraftRoll(db, saveId, rollDate);
  if (
    updated &&
    updated.tamePickedIds.length >= 2 &&
    updated.chibiPickedIds.length >= 2
  ) {
    await db.batch([
      db
        .prepare(
          `UPDATE daily_draft_rolls SET completed = 1
           WHERE save_id = ?1 AND roll_date = ?2`
        )
        .bind(saveId, rollDate),
      db
        .prepare(
          `UPDATE saves
           SET last_daily_roll_date = ?1,
               updated_at = datetime('now')
           WHERE save_id = ?2`
        )
        .bind(rollDate, saveId),
    ]);
  }

  return { unlockedNames, shattered, totalEssenceGained };
}
