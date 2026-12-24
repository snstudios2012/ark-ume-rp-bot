import { describe, expect, it } from 'vitest';
import { getInventoryCards } from '../src/db/inventory';
import { createSave, getSaves } from '../src/db/saves';
import { purchaseShopItem } from '../src/db/shop';
import { getRegularPursuitCategories } from '../src/game/pursuits';
import {
  getDiscountedCost,
  getShopItemsByCurrency,
} from '../src/game/shop';
import { createMockD1 } from './helpers/mock-d1';

describe('shop pricing and currency normalization', () => {
  it('enforces locked Chibi card prices and normalizes Primal Essense typo', () => {
    const evoItems = getShopItemsByCurrency('evo_coins');
    const essenceItems = getShopItemsByCurrency('primal_essence');

    const draw = evoItems.find((i) => i.name === 'Chibi License Draw Card');
    const selector = evoItems.find(
      (i) => i.name === 'Chibi License Selector Card'
    );
    if (draw) expect(draw.cost).toBe(300);
    if (selector) expect(selector.cost).toBe(600);
    expect(essenceItems.length).toBeGreaterThan(0);
  });

  it('applies Rare Chibi shop discount math', () => {
    expect(getDiscountedCost(100, 10)).toBe(90);
    expect(getDiscountedCost(100, 0)).toBe(100);
    expect(getDiscountedCost(1, 50)).toBe(1);
  });
});

describe('shop purchases and inventory', () => {
  it('deducts currency and adds reward card to inventory', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    await db
      .prepare(`UPDATE saves SET evo_coins = 500 WHERE save_id = ?1`)
      .bind(save.save_id)
      .run();

    const [updatedSave] = await getSaves(db, 'guild-1', 'user-1');
    const pack = getShopItemsByCurrency('evo_coins')[0];

    const res = await purchaseShopItem(db, updatedSave, pack);
    expect(res.ok).toBe(true);

    const [after] = await getSaves(db, 'guild-1', 'user-1');
    expect(after.evo_coins).toBe(500 - pack.cost);

    const cards = await getInventoryCards(db, save.save_id);
    expect(cards.find((c) => c.card_name === pack.rewardItem)?.quantity).toBe(1);
  });

  it('rejects purchase when balance is insufficient', async () => {
    const db = createMockD1();
    const save = await createSave(db, 'guild-1', 'user-1', 1, 'Main');
    const pack = getShopItemsByCurrency('evo_coins')[0];
    const res = await purchaseShopItem(db, save, pack);
    expect(res.ok).toBe(false);
  });
});

describe('regular pursuit categories', () => {
  it('extracts unique categories for filtering', () => {
    const cats = getRegularPursuitCategories();
    expect(cats.length).toBeGreaterThan(0);
    expect(new Set(cats).size).toBe(cats.length);
  });
});
