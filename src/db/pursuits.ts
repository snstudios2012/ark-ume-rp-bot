import { calculateChibiPassives } from '../game/chibi-passives';
import { getUtcDateKey } from '../game/daily-draft';
import {
  calculateDailyPursuitCoins,
  getUtcWeekKey,
  normalizeCardReward,
  type CalendarPursuitEntry,
  type PursuitEntry,
} from '../game/pursuits';
import { didStreakMultiplierUpgrade, getStreakMultiplier } from '../game/streaks';
import { getOwnedChibiIds } from './licenses';
import type { SaveSlot } from './saves';

export async function getCompletedPursuitKeys(
  db: D1Database,
  saveId: string
): Promise<Set<string>> {
  const result = await db
    .prepare(`SELECT pursuit_key FROM pursuit_completions WHERE save_id = ?1`)
    .bind(saveId)
    .all<{ pursuit_key: string }>();

  return new Set((result.results ?? []).map((r) => r.pursuit_key));
}

export async function addCardToInventory(
  db: D1Database,
  saveId: string,
  cardName: string,
  quantity = 1
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO inventory_cards (save_id, card_name, quantity)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(save_id, card_name)
       DO UPDATE SET quantity = quantity + excluded.quantity,
                     updated_at = datetime('now')`
    )
    .bind(saveId, cardName, quantity)
    .run();
}

export interface DailyCompletionResult {
  alreadyCompleted: boolean;
  coinsEarned: number;
  cardReward: string | null;
  newStreak: number;
  usedStreakShield: boolean;
  multiplierUpgraded: boolean;
  newMultiplier: number;
}

export async function completeDailyPursuit(
  db: D1Database,
  save: SaveSlot,
  pursuit: CalendarPursuitEntry,
  now: Date = new Date()
): Promise<DailyCompletionResult> {
  const todayKey = getUtcDateKey(now);
  const pursuitKey = `daily:${todayKey}`;

  const existing = await db
    .prepare(
      `SELECT pursuit_key FROM pursuit_completions WHERE save_id = ?1 AND pursuit_key = ?2`
    )
    .bind(save.save_id, pursuitKey)
    .first<{ pursuit_key: string }>();

  if (existing) {
    return {
      alreadyCompleted: true,
      coinsEarned: 0,
      cardReward: null,
      newStreak: save.streak,
      usedStreakShield: false,
      multiplierUpgraded: false,
      newMultiplier: getStreakMultiplier(save.streak),
    };
  }

  const yesterday = new Date(now.getTime() - 86400000);
  const yesterdayKey = getUtcDateKey(yesterday);

  const chibiIds = await getOwnedChibiIds(db, save.save_id);
  const passives = calculateChibiPassives(
    chibiIds,
    save.streak_shields_used,
    save.free_rerolls_used
  );

  let newStreak = 1;
  let usedStreakShield = false;
  let nextShieldsUsed = save.streak_shields_used;

  if (!save.last_daily_pursuit_date) {
    newStreak = 1;
  } else if (save.last_daily_pursuit_date === yesterdayKey) {
    newStreak = save.streak + 1;
  } else if (save.streak > 0 && passives.streakShieldsLeft > 0) {
    newStreak = save.streak + 1;
    usedStreakShield = true;
    nextShieldsUsed += 1;
  } else {
    newStreak = 1;
  }

  const upgrade = didStreakMultiplierUpgrade(save.streak, newStreak);
  const multiplier = getStreakMultiplier(newStreak);
  const coinsEarned = calculateDailyPursuitCoins(
    pursuit.evo_coins,
    multiplier,
    passives.coinMultiplierBonusPct,
    passives.dailyPassiveCoins
  );
  const maxStreak = Math.max(save.max_streak, newStreak);
  const cardReward = normalizeCardReward(pursuit.reward);

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO pursuit_completions (save_id, pursuit_key, pursuit_type)
         VALUES (?1, ?2, 'daily')`
      )
      .bind(save.save_id, pursuitKey),
    db
      .prepare(
        `UPDATE saves
         SET evo_coins = evo_coins + ?1,
             streak = ?2,
             max_streak = ?3,
             streak_shields_used = ?4,
             last_daily_pursuit_date = ?5,
             updated_at = datetime('now')
         WHERE save_id = ?6`
      )
      .bind(coinsEarned, newStreak, maxStreak, nextShieldsUsed, todayKey, save.save_id),
  ];

  if (cardReward) {
    statements.push(
      db
        .prepare(
          `INSERT INTO inventory_cards (save_id, card_name, quantity)
           VALUES (?1, ?2, 1)
           ON CONFLICT(save_id, card_name)
           DO UPDATE SET quantity = quantity + 1,
                         updated_at = datetime('now')`
        )
        .bind(save.save_id, cardReward)
    );
  }

  await db.batch(statements);

  return {
    alreadyCompleted: false,
    coinsEarned,
    cardReward,
    newStreak,
    usedStreakShield,
    multiplierUpgraded: upgrade.upgraded,
    newMultiplier: multiplier,
  };
}

export async function completeWeeklyPursuit(
  db: D1Database,
  saveId: string,
  now: Date = new Date()
): Promise<{ alreadyCompleted: boolean; cardReward: string }> {
  const weekKey = getUtcWeekKey(now);
  const pursuitKey = `weekly:${weekKey}`;
  const cardReward = 'Blueprint Selector Card';

  const existing = await db
    .prepare(
      `SELECT pursuit_key FROM pursuit_completions WHERE save_id = ?1 AND pursuit_key = ?2`
    )
    .bind(saveId, pursuitKey)
    .first<{ pursuit_key: string }>();

  if (existing) {
    return { alreadyCompleted: true, cardReward };
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO pursuit_completions (save_id, pursuit_key, pursuit_type)
         VALUES (?1, ?2, 'weekly')`
      )
      .bind(saveId, pursuitKey),
    db
      .prepare(
        `INSERT INTO inventory_cards (save_id, card_name, quantity)
         VALUES (?1, ?2, 1)
         ON CONFLICT(save_id, card_name)
         DO UPDATE SET quantity = quantity + 1,
                       updated_at = datetime('now')`
      )
      .bind(saveId, cardReward),
  ]);

  return { alreadyCompleted: false, cardReward };
}

export async function completeRegularPursuit(
  db: D1Database,
  saveId: string,
  pursuit: PursuitEntry
): Promise<{
  alreadyCompleted: boolean;
  coinsEarned: number;
  cardReward: string | null;
}> {
  const pursuitKey = `regular:${pursuit.pursuit_id}`;
  const existing = await db
    .prepare(
      `SELECT pursuit_key FROM pursuit_completions WHERE save_id = ?1 AND pursuit_key = ?2`
    )
    .bind(saveId, pursuitKey)
    .first<{ pursuit_key: string }>();

  if (existing) {
    return { alreadyCompleted: true, coinsEarned: 0, cardReward: null };
  }

  const coinsEarned = pursuit.coin_reward;
  const cardReward = normalizeCardReward(pursuit.card_reward);

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO pursuit_completions (save_id, pursuit_key, pursuit_type)
         VALUES (?1, ?2, 'regular')`
      )
      .bind(saveId, pursuitKey),
    db
      .prepare(
        `UPDATE saves
         SET evo_coins = evo_coins + ?1,
             updated_at = datetime('now')
         WHERE save_id = ?2`
      )
      .bind(coinsEarned, saveId),
  ];

  if (cardReward) {
    statements.push(
      db
        .prepare(
          `INSERT INTO inventory_cards (save_id, card_name, quantity)
           VALUES (?1, ?2, 1)
           ON CONFLICT(save_id, card_name)
           DO UPDATE SET quantity = quantity + 1,
                         updated_at = datetime('now')`
        )
        .bind(saveId, cardReward)
    );
  }

  await db.batch(statements);

  return { alreadyCompleted: false, coinsEarned, cardReward };
}
