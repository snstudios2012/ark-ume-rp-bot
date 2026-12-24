import { describe, expect, it } from 'vitest';
import {
  claimDailyDraftPicks,
  saveDailyDraftRoll,
} from '../src/db/daily-draft';
import { unlockLicenses } from '../src/db/licenses';
import { createSave, deleteSave, getSaves, resetSave } from '../src/db/saves';
import { addCodeVaultEntry, getActiveCodeVaultEntries } from '../src/db/vault';
import {
  getGlobalFeaturedChibi,
  getGlobalFeaturedTame,
  rollDailyDraftOptions,
} from '../src/game/daily-draft';
import {
  getChibiShatterEssence,
  getTameShatterEssence,
} from '../src/game/shatter';
import {
  didStreakMultiplierUpgrade,
  getStreakMultiplier,
} from '../src/game/streaks';
import { createMockD1 } from './helpers/mock-d1';

describe('streak multiplier milestones', () => {
  it('maps days to exact 1x-7x tiers', () => {
    expect(getStreakMultiplier(1)).toBe(1);
    expect(getStreakMultiplier(7)).toBe(1);
    expect(getStreakMultiplier(8)).toBe(2);
    expect(getStreakMultiplier(22)).toBe(3);
    expect(getStreakMultiplier(46)).toBe(4);
    expect(getStreakMultiplier(91)).toBe(5);
    expect(getStreakMultiplier(151)).toBe(6);
    expect(getStreakMultiplier(241)).toBe(7);
    expect(getStreakMultiplier(365)).toBe(7);
  });

  it('detects multiplier upgrades', () => {
    expect(didStreakMultiplierUpgrade(7, 8).upgraded).toBe(true);
    expect(didStreakMultiplierUpgrade(8, 9).upgraded).toBe(false);
  });
});

describe('auto-shatter math', () => {
  it('calculates Primal Essence yields for tames and chibis', () => {
    expect(getTameShatterEssence(1)).toBe(10);
    expect(getTameShatterEssence(3)).toBe(25);
    expect(getTameShatterEssence(5)).toBe(50);
    expect(getChibiShatterEssence('Common')).toBe(10);
    expect(getChibiShatterEssence('Rare')).toBe(25);
    expect(getChibiShatterEssence('Legendary')).toBe(50);
  });
});

describe('daily draft roll and auto-shatter', () => {
  it('rolls 5 unique tames and 5 unique chibis including deterministic global featured', () => {
    const dateKey = '2026-12-24';
    const featuredTame = getGlobalFeaturedTame(dateKey);
    const featuredChibi = getGlobalFeaturedChibi(dateKey);

    const { tameOptions, chibiOptions } = rollDailyDraftOptions(dateKey);
    expect(tameOptions).toHaveLength(5);
    expect(chibiOptions).toHaveLength(5);
    expect(tameOptions[4].id).toBe(featuredTame.id);
    expect(chibiOptions[4].id).toBe(featuredChibi.id);
    expect(new Set(tameOptions.map((t) => t.id)).size).toBe(5);
    expect(new Set(chibiOptions.map((c) => c.id)).size).toBe(5);
  });

  it('auto-shatters duplicate picks into Primal Essence', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const dateKey = '2026-12-24';
    const { tameOptions, chibiOptions } = rollDailyDraftOptions(dateKey);

    await saveDailyDraftRoll(
      db,
      save.save_id,
      dateKey,
      tameOptions.map((t) => t.id),
      chibiOptions.map((c) => c.id)
    );
    await unlockLicenses(db, save.save_id, 'tame', [tameOptions[0].id]);

    const result = await claimDailyDraftPicks(
      db,
      save.save_id,
      dateKey,
      'tame',
      [tameOptions[0].id, tameOptions[1].id]
    );

    expect(result.shattered).toHaveLength(1);
    expect(result.unlockedNames).toHaveLength(1);
    expect(result.totalEssenceGained).toBeGreaterThan(0);

    const saves = await getSaves(db, 'guild-1', 'user-1');
    expect(saves[0].primal_essence).toBe(result.totalEssenceGained);
  });
});

describe('code_vault cleanup on reset and delete', () => {
  it('clears code_vault entries when resetting or deleting a save slot', async () => {
    const db = createMockD1();
    const s1 = await createSave(db, 'guild-1', 'user-1', 1, 'One');
    const s2 = await createSave(db, 'guild-1', 'user-1', 2, 'Two');

    await addCodeVaultEntry(db, s1.save_id, 'Starter Kit', 'cheat test');
    await addCodeVaultEntry(db, s2.save_id, 'Starter Kit', 'cheat test 2');

    await resetSave(db, 'guild-1', 'user-1', s1.save_id);
    expect(await getActiveCodeVaultEntries(db, s1.save_id)).toHaveLength(0);
    expect(await getActiveCodeVaultEntries(db, s2.save_id)).toHaveLength(1);

    await deleteSave(db, 'guild-1', 'user-1', s2.save_id);
    expect(await getActiveCodeVaultEntries(db, s2.save_id)).toHaveLength(0);
  });
});
