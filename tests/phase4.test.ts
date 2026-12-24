import { describe, expect, it } from 'vitest';
import {
  completeDailyPursuit,
  completeRegularPursuit,
  completeWeeklyPursuit,
} from '../src/db/pursuits';
import { createSave, getSaves } from '../src/db/saves';
import {
  calculateDailyPursuitCoins,
  getRegularPursuits,
  normalizeCardReward,
} from '../src/game/pursuits';
import { createMockD1 } from './helpers/mock-d1';

describe('pursuits math and normalization', () => {
  it('treats "None" card_reward as null', () => {
    expect(normalizeCardReward('None')).toBeNull();
    expect(normalizeCardReward('none')).toBeNull();
    expect(normalizeCardReward('')).toBeNull();
    expect(normalizeCardReward('Recolor Card')).toBe('Recolor Card');
  });

  it('applies streak multiplier and chibi passives to daily pursuit coins', () => {
    expect(calculateDailyPursuitCoins(20, 2, 0, 1)).toBe(41);
    expect(calculateDailyPursuitCoins(100, 1, 10, 0)).toBe(110);
  });
});

describe('pursuits completions', () => {
  it('completes daily pursuit, increments streak, and awards coins and card', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const result = await completeDailyPursuit(
      db,
      save,
      {
        date: 'Dec 24, 2026',
        pursuit_name: 'Tame a Dodo',
        pursuit_type: 'TAME',
        reward: 'Recolor Card',
        evo_coins: 20,
      },
      new Date('2026-12-24T12:00:00Z')
    );

    expect(result.alreadyCompleted).toBe(false);
    expect(result.newStreak).toBe(1);
    expect(result.coinsEarned).toBe(20);
    expect(result.cardReward).toBe('Recolor Card');

    const [updated] = await getSaves(db, 'guild-1', 'user-1');
    expect(updated.evo_coins).toBe(20);
    expect(updated.streak).toBe(1);
    expect(updated.max_streak).toBe(1);
  });

  it('completes weekly pursuit awarding Blueprint Selector Card', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const result = await completeWeeklyPursuit(
      db,
      save.save_id,
      new Date('2026-12-24T12:00:00Z')
    );
    expect(result.alreadyCompleted).toBe(false);
    expect(result.cardReward).toBe('Blueprint Selector Card');
  });

  it('completes regular pursuit once without streak multiplier', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const regular = getRegularPursuits()[0];
    const first = await completeRegularPursuit(db, save.save_id, regular);
    const second = await completeRegularPursuit(db, save.save_id, regular);

    expect(first.alreadyCompleted).toBe(false);
    expect(first.coinsEarned).toBe(regular.coin_reward);
    expect(second.alreadyCompleted).toBe(true);
  });
});
