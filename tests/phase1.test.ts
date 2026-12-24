import { describe, expect, it } from 'vitest';
import {
  completeStarterDraftRoll,
  getStarterDraftRoll,
  saveStarterDraftRoll,
} from '../src/db/licenses';
import {
  createSave,
  getSaves,
  resetSave,
  setSaveDifficulty,
  updateStarterKit,
} from '../src/db/saves';
import { calculateMaxWildLevel, calculateQuality } from '../src/game/quality';
import { rollStarterDraftOptions } from '../src/game/starter-draft';
import {
  getEligibleStarterTames,
  getStarterGearCodes,
  getStarterMaps,
  rollStarterTame,
} from '../src/game/starter-kit';
import { createMockD1 } from './helpers/mock-d1';

describe('quality and max wild level math', () => {
  it('computes ln(difficulty^2) and difficulty * 25', () => {
    expect(calculateQuality(5)).toBeCloseTo(Math.log(25), 2);
    expect(calculateMaxWildLevel(5)).toBe(125);
    expect(() => calculateQuality(0)).toThrow();
    expect(() => calculateMaxWildLevel(-1)).toThrow();
  });
});

describe('starter kit', () => {
  it('loads 7 maps from starterKit.json', () => {
    expect(getStarterMaps()).toHaveLength(7);
  });

  it('excludes restricted tames on Aberration and Genesis 1', () => {
    const abPool = getEligibleStarterTames('map_aberration');
    const gen1Pool = getEligibleStarterTames('map_genesis1');
    const islandPool = getEligibleStarterTames('map_island');

    expect(abPool.every((t) => t.restricted !== 'yes')).toBe(true);
    expect(gen1Pool.every((t) => t.restricted !== 'yes')).toBe(true);
    expect(islandPool.length).toBeGreaterThan(abPool.length);

    const rolled = rollStarterTame('map_aberration', null, () => 0.5);
    expect(rolled.restricted).not.toBe('yes');
  });

  it('generates gear spawn codes with calculated quality', () => {
    const gear = getStarterGearCodes(5);
    const quality = calculateQuality(5);
    expect(gear.length).toBeGreaterThanOrEqual(7);
    expect(gear.find((g) => g.id === 'armor_flak')?.code).toContain(
      String(quality)
    );
    expect(gear.find((g) => g.id === 'ammo_tranq_arrows')?.code).toBe(
      'cheat gfi Ammo_ArrowTranq 100 0 0'
    );
  });
});

describe('starter draft roll', () => {
  it('rolls 25 unique tame options from tameDB.json', () => {
    const options = rollStarterDraftOptions(25);
    expect(options).toHaveLength(25);
    const uniqueIds = new Set(options.map((o) => o.id));
    expect(uniqueIds.size).toBe(25);
  });
});

describe('save reset isolation', () => {
  it('resets only the targeted save slot without affecting other slots', async () => {
    const db = createMockD1();
    const s1 = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const s2 = await createSave(db, 'guild-1', 'user-1', 2, 'Alt');

    await setSaveDifficulty(db, 'guild-1', 'user-1', s1.save_id, 6);
    await updateStarterKit(db, 'guild-1', 'user-1', s1.save_id, {
      state: 'completed',
      mapId: 'map_island',
      rerollsUsed: 2,
      tameId: 'tame_stego',
    });
    await saveStarterDraftRoll(db, s1.save_id, ['a', 'b', 'c', 'd', 'e']);
    await completeStarterDraftRoll(db, s1.save_id, ['a', 'b', 'c', 'd', 'e']);

    await setSaveDifficulty(db, 'guild-1', 'user-1', s2.save_id, 4);

    await resetSave(db, 'guild-1', 'user-1', s1.save_id);

    const saves = await getSaves(db, 'guild-1', 'user-1');
    const afterS1 = saves.find((s) => s.save_id === s1.save_id)!;
    const afterS2 = saves.find((s) => s.save_id === s2.save_id)!;

    expect(afterS1.difficulty_value).toBeNull();
    expect(afterS1.starter_kit_state).toBe('pending');
    expect(afterS1.starter_kit_rerolls_used).toBe(0);
    expect(afterS1.starter_draft_completed).toBe(0);
    expect(await getStarterDraftRoll(db, s1.save_id)).toBeNull();

    // Slot 2 must remain untouched
    expect(afterS2.difficulty_value).toBe(4);
  });
});
