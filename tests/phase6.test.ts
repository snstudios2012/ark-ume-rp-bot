import { describe, expect, it } from 'vitest';
import {
  consumeInventoryCard,
  grantOrShatterLicense,
} from '../src/db/cards';
import { addCardToInventory } from '../src/db/pursuits';
import { createSave, getSaves } from '../src/db/saves';
import {
  drawFromPool,
  getPoolOptionsForCategory,
  stitchRewardCode,
} from '../src/game/cards';
import { createMockD1 } from './helpers/mock-d1';

describe('spawn code stitching', () => {
  it('passes through cheat/summon commands verbatim', () => {
    expect(
      stitchRewardCode(
        {
          item_name: 'Test',
          reward_category: 'Special',
          type: 'Command',
          gfi_path: 'cheat destroywilddinos',
          base_qty: 1,
          requires_quality: 0,
        },
        3.22,
        false
      )
    ).toBe('cheat destroywilddinos');
  });

  it('stitches gfi commands with quality and blueprint flag', () => {
    const item = {
      item_name: 'Rex Saddle',
      reward_category: 'Blueprint/Saddle',
      type: 'Saddle',
      gfi_path: 'RexSaddle',
      base_qty: 1,
      requires_quality: 1,
    };
    expect(stitchRewardCode(item, 3.22, false)).toBe(
      'cheat gfi RexSaddle 1 3.22 0'
    );
    expect(stitchRewardCode(item, 3.22, true)).toBe(
      'cheat gfi RexSaddle 1 3.22 1'
    );
  });
});

describe('reward pools', () => {
  it('maps Saddle, Blueprint, Tames, Chibi, and Recolor pools', () => {
    const saddles = getPoolOptionsForCategory('Saddle', 2.5);
    const bps = getPoolOptionsForCategory('Blueprint', 2.5);
    const tames = getPoolOptionsForCategory('Tames', 2.5);
    const chibis = getPoolOptionsForCategory('Chibi', 2.5);
    const colors = getPoolOptionsForCategory('Recolor', 2.5);

    expect(saddles.length).toBeGreaterThan(0);
    expect(bps.length).toBeGreaterThanOrEqual(saddles.length);
    expect(tames.length).toBeGreaterThan(100);
    expect(chibis.length).toBeGreaterThan(100);
    expect(colors.length).toBeGreaterThan(100);
    expect(drawFromPool(saddles)).not.toBeNull();
  });
});

describe('card consumption and license auto-shatter', () => {
  it('consumes card once and rejects when empty', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    await addCardToInventory(db, save.save_id, 'Recolor Card', 1);

    expect(
      await consumeInventoryCard(db, save.save_id, 'Recolor Card')
    ).toBe(true);
    expect(
      await consumeInventoryCard(db, save.save_id, 'Recolor Card')
    ).toBe(false);
  });

  it('unlocks new license and auto-shatters duplicate into Primal Essence', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');

    const first = await grantOrShatterLicense(
      db,
      save.save_id,
      'tame',
      'ankylosaurus',
      15
    );
    expect(first.unlocked).toBe(true);

    const second = await grantOrShatterLicense(
      db,
      save.save_id,
      'tame',
      'ankylosaurus',
      15
    );
    expect(second.unlocked).toBe(false);
    expect(second.essenceGained).toBe(15);

    const [after] = await getSaves(db, 'guild-1', 'user-1');
    expect(after.primal_essence).toBe(15);
  });
});
