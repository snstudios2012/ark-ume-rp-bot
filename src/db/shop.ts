import { calculateChibiPassives } from '../game/chibi-passives';
import { getDiscountedCost, type ShopItem } from '../game/shop';
import { getOwnedChibiIds } from './licenses';
import type { SaveSlot } from './saves';

export interface PurchaseResult {
  ok: boolean;
  message: string;
  costPaid?: number;
}

export async function purchaseShopItem(
  db: D1Database,
  save: SaveSlot,
  item: ShopItem
): Promise<PurchaseResult> {
  const chibiIds = await getOwnedChibiIds(db, save.save_id);
  const passives = calculateChibiPassives(
    chibiIds,
    save.streak_shields_used,
    save.free_rerolls_used
  );
  const finalCost = getDiscountedCost(item.cost, passives.shopDiscountPct);

  const isCoins = item.currency === 'evo_coins';
  const currentBalance = isCoins ? save.evo_coins : save.primal_essence;
  const currencyLabel = isCoins ? 'Evo Coins' : 'Primal Essence';

  if (currentBalance < finalCost) {
    return {
      ok: false,
      message: `Not enough ${currencyLabel}. Need **${finalCost.toLocaleString()}**, have **${currentBalance.toLocaleString()}**.`,
    };
  }

  const col = isCoins ? 'evo_coins' : 'primal_essence';

  await db.batch([
    db
      .prepare(
        `UPDATE saves
         SET ${col} = ${col} - ?1,
             updated_at = datetime('now')
         WHERE save_id = ?2`
      )
      .bind(finalCost, save.save_id),
    db
      .prepare(
        `INSERT INTO inventory_cards (save_id, card_name, quantity)
         VALUES (?1, ?2, 1)
         ON CONFLICT(save_id, card_name)
         DO UPDATE SET quantity = quantity + 1,
                       updated_at = datetime('now')`
      )
      .bind(save.save_id, item.rewardItem),
  ]);

  return {
    ok: true,
    costPaid: finalCost,
    message: `✅ Purchased **${item.name}** for **${finalCost.toLocaleString()} ${currencyLabel}**! Added **${item.rewardItem}** to your Inventory.`,
  };
}
