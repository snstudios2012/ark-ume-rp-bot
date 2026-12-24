import { getAllCards, getCardByName } from '../game/cards';
import { getOrCreateDefaultSave } from './saves';

export async function adminAdjustCurrency(
  db: D1Database,
  guildId: string,
  targetUserId: string,
  currency: 'evo_coins' | 'primal_essence',
  delta: number
): Promise<{ newBalance: number; saveName: string }> {
  const save = await getOrCreateDefaultSave(db, guildId, targetUserId);
  const current = currency === 'evo_coins' ? save.evo_coins : save.primal_essence;
  const newBalance = Math.max(0, current + Math.round(delta));

  await db
    .prepare(
      `UPDATE saves
       SET ${currency} = ?1,
           updated_at = datetime('now')
       WHERE save_id = ?2`
    )
    .bind(newBalance, save.save_id)
    .run();

  return { newBalance, saveName: save.name };
}

export async function adminGrantCard(
  db: D1Database,
  guildId: string,
  targetUserId: string,
  cardName: string,
  quantity: number
): Promise<{ ok: boolean; message: string }> {
  const card = getCardByName(cardName);
  if (!card) {
    return {
      ok: false,
      message: `❌ Card \`${cardName}\` not found in cardDB.json.`,
    };
  }
  const qty = Math.max(1, Math.min(999, Math.round(quantity)));
  const save = await getOrCreateDefaultSave(db, guildId, targetUserId);
  await db
    .prepare(
      `INSERT INTO inventory_cards (save_id, card_name, quantity)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(save_id, card_name)
       DO UPDATE SET quantity = quantity + excluded.quantity,
                     updated_at = datetime('now')`
    )
    .bind(save.save_id, card.card_name, qty)
    .run();

  return {
    ok: true,
    message: `✅ Granted **${qty}× ${card.card_name}** to <@${targetUserId}> (Slot ${save.slot_number} — ${save.name}).`,
  };
}

export async function adminGrantAllCards(
  db: D1Database,
  guildId: string,
  targetUserId: string,
  quantity: number
): Promise<{ count: number; saveName: string }> {
  const qty = Math.max(1, Math.min(99, Math.round(quantity)));
  const save = await getOrCreateDefaultSave(db, guildId, targetUserId);
  const allCards = getAllCards();

  const statements = allCards.map((card) =>
    db
      .prepare(
        `INSERT INTO inventory_cards (save_id, card_name, quantity)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(save_id, card_name)
         DO UPDATE SET quantity = quantity + excluded.quantity,
                       updated_at = datetime('now')`
      )
      .bind(save.save_id, card.card_name, qty)
  );

  await db.batch(statements);
  return { count: allCards.length, saveName: save.name };
}
