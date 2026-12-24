import { getShopItemsByCurrency } from '../game/shop';
import { consumeInventoryCard } from './cards';

export const LICENSE_SELL_BACK_COINS = 50;

export function getCardSellBackValue(cardName: string): number {
  const evoItems = getShopItemsByCurrency('evo_coins');
  const match = evoItems.find(
    (i) => i.rewardItem.toLowerCase() === cardName.toLowerCase()
  );
  if (match) {
    return Math.max(1, Math.floor(match.cost * 0.5));
  }
  return 10;
}

export async function sellCardToSystem(
  db: D1Database,
  saveId: string,
  cardName: string
): Promise<{ ok: boolean; coinsEarned: number; message: string }> {
  const consumed = await consumeInventoryCard(db, saveId, cardName);
  if (!consumed) {
    return {
      ok: false,
      coinsEarned: 0,
      message: `You do not own **${cardName}**.`,
    };
  }
  const coinsEarned = getCardSellBackValue(cardName);
  await db
    .prepare(
      `UPDATE saves
       SET evo_coins = evo_coins + ?1,
           updated_at = datetime('now')
       WHERE save_id = ?2`
    )
    .bind(coinsEarned, saveId)
    .run();
  return {
    ok: true,
    coinsEarned,
    message: `✅ Sold **${cardName}** for **+${coinsEarned} Evo Coins**.`,
  };
}

export async function sellLicenseToSystem(
  db: D1Database,
  saveId: string,
  licenseType: 'tame' | 'chibi',
  itemId: string
): Promise<{ ok: boolean; coinsEarned: number; message: string }> {
  const del = await db
    .prepare(
      `DELETE FROM licenses
       WHERE save_id = ?1 AND license_type = ?2 AND item_id = ?3`
    )
    .bind(saveId, licenseType, itemId)
    .run();

  if (!del.meta.changes) {
    return {
      ok: false,
      coinsEarned: 0,
      message: 'License not found in your inventory.',
    };
  }

  await db
    .prepare(
      `UPDATE saves
       SET evo_coins = evo_coins + ?1,
           updated_at = datetime('now')
       WHERE save_id = ?2`
    )
    .bind(LICENSE_SELL_BACK_COINS, saveId)
    .run();

  return {
    ok: true,
    coinsEarned: LICENSE_SELL_BACK_COINS,
    message: `✅ Sold **${itemId}** (${licenseType}) for **+${LICENSE_SELL_BACK_COINS} Evo Coins**.`,
  };
}
