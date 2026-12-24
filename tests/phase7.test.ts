import { describe, expect, it } from 'vitest';
import {
  adminAdjustCurrency,
  adminGrantAllCards,
  adminGrantCard,
} from '../src/db/admin';
import { getInventoryCards } from '../src/db/inventory';
import { addCardToInventory } from '../src/db/pursuits';
import { createSave, getSaves, incrementDeathCount } from '../src/db/saves';
import {
  getCardSellBackValue,
  sellCardToSystem,
  sellLicenseToSystem,
} from '../src/db/trading';
import {
  getZoologistTamedSet,
  toggleZoologistTame,
} from '../src/db/zoologist';
import { unlockLicenses } from '../src/db/licenses';
import { getZoologistCreatures } from '../src/game/zoologist';
import { createMockD1 } from './helpers/mock-d1';

describe('master zoologist and death counter', () => {
  it('loads creatures and toggles tamed status', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const creatures = getZoologistCreatures();
    expect(creatures.length).toBeGreaterThan(50);

    expect(await toggleZoologistTame(db, save.save_id, creatures[0])).toBe(true);
    expect((await getZoologistTamedSet(db, save.save_id)).has(creatures[0])).toBe(true);
    expect(await toggleZoologistTame(db, save.save_id, creatures[0])).toBe(false);
  });

  it('increments death counter on save', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    await incrementDeathCount(db, save.save_id, 2);
    const [after] = await getSaves(db, 'guild-1', 'user-1');
    expect(after.death_count).toBe(2);
  });
});

describe('trading zone system sell-back', () => {
  it('sells card for 50% Evo Coin cost and license for 50 Evo Coins', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    await addCardToInventory(db, save.save_id, 'Primitive Resource Card', 1);
    const expected = getCardSellBackValue('Primitive Resource Card');

    const cardRes = await sellCardToSystem(
      db,
      save.save_id,
      'Primitive Resource Card'
    );
    expect(cardRes.ok).toBe(true);
    expect(cardRes.coinsEarned).toBe(expected);

    await unlockLicenses(db, save.save_id, 'tame', ['ankylosaurus']);
    const licRes = await sellLicenseToSystem(
      db,
      save.save_id,
      'tame',
      'ankylosaurus'
    );
    expect(licRes.ok).toBe(true);
    expect(licRes.coinsEarned).toBe(50);
  });
});

describe('admin testing tools', () => {
  it('adjusts user coins/essence and clamps at 0', async () => {
    const db = createMockD1();
    await adminAdjustCurrency(db, 'guild-1', 'user-1', 'evo_coins', 500);
    let [save] = await getSaves(db, 'guild-1', 'user-1');
    expect(save.evo_coins).toBe(500);

    await adminAdjustCurrency(db, 'guild-1', 'user-1', 'evo_coins', -9999);
    [save] = await getSaves(db, 'guild-1', 'user-1');
    expect(save.evo_coins).toBe(0);
  });

  it('grants single card or all cards to user inventory', async () => {
    const db = createMockD1();
    const single = await adminGrantCard(
      db,
      'guild-1',
      'user-1',
      'Recolor Card',
      3
    );
    expect(single.ok).toBe(true);

    const all = await adminGrantAllCards(db, 'guild-1', 'user-2', 1);
    expect(all.count).toBeGreaterThan(20);
    const [save2] = await getSaves(db, 'guild-1', 'user-2');
    const inv2 = await getInventoryCards(db, save2.save_id);
    expect(inv2.length).toBe(all.count);
  });
});
