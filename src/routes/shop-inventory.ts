import {
  consumeInventoryCard,
  grantOrShatterLicense,
} from '../db/cards';
import { getInventoryCards, getOwnedLicenseIds } from '../db/inventory';
import { getOwnedChibiIds } from '../db/licenses';
import { getOrCreateDefaultSave } from '../db/saves';
import { purchaseShopItem } from '../db/shop';
import { addCodeVaultEntry } from '../db/vault';
import {
  drawFromPool,
  getCardByName,
  getPoolOptionsForCategory,
  getSubCategories,
  redeemNormalCard,
} from '../game/cards';
import { calculateChibiPassives } from '../game/chibi-passives';
import { calculateQuality } from '../game/quality';
import {
  getShopItemById,
  getShopItemsByCurrency,
  type ShopCurrency,
} from '../game/shop';
import {
  buildCrateCommand,
  buildHordeCommand,
  buildLevelUpAoeCommand,
  buildLevelUpCommand,
  buildTimeCommand,
} from '../game/special-cards';
import {
  buildCardRedeemedResponse,
  buildSelectorCategoryResponse,
  buildSelectorPageResponse,
} from '../ui/cards';
import { buildInventoryResponse, type InventoryTab } from '../ui/inventory';
import { buildShopConfirmResponse, buildShopResponse } from '../ui/shop';
import {
  buildSpecialCardModal,
  detectSpecialCardKind,
  type SpecialCardKind,
} from '../ui/special-cards';
import { buildConfirmResponse } from '../ui/confirm';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleShopInventoryComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (
    customId === 'nav:shop' ||
    customId.startsWith('shop:tab:') ||
    customId.startsWith('shop:page:')
  ) {
    const parts = customId.split(':');
    const currency: ShopCurrency =
      parts[2] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
    const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
    const passives = calculateChibiPassives(
      chibiIds,
      save.streak_shields_used,
      save.free_rerolls_used
    );
    return jsonResponse(
      buildShopResponse({
        save,
        items: getShopItemsByCurrency(currency),
        currency,
        discountPct: passives.shopDiscountPct,
        page,
      })
    );
  }

  if (customId.startsWith('shop:buy_ask:')) {
    const parts = customId.split(':');
    const itemId = parts[2] ?? '';
    const currency: ShopCurrency =
      parts[3] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
    const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
    const item = getShopItemById(itemId);
    if (!item) {
      return ephemeralMessage('Shop item not found.');
    }
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
    const passives = calculateChibiPassives(
      chibiIds,
      save.streak_shields_used,
      save.free_rerolls_used
    );
    return jsonResponse(
      buildShopConfirmResponse({
        save,
        item,
        currency,
        discountPct: passives.shopDiscountPct,
        page,
      })
    );
  }

  if (customId.startsWith('shop:buy_confirm:')) {
    const parts = customId.split(':');
    const itemId = parts[2] ?? '';
    const currency: ShopCurrency =
      parts[3] === 'primal_essence' ? 'primal_essence' : 'evo_coins';
    const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
    const item = getShopItemById(itemId);
    if (!item) {
      return ephemeralMessage('Shop item not found.');
    }
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const result = await purchaseShopItem(env.DB, save, item);
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const chibiIds = await getOwnedChibiIds(env.DB, updated.save_id);
    const passives = calculateChibiPassives(
      chibiIds,
      updated.streak_shields_used,
      updated.free_rerolls_used
    );
    const balanceLabel =
      currency === 'evo_coins'
        ? `${updated.evo_coins.toLocaleString()} Evo Coins`
        : `${updated.primal_essence.toLocaleString()} Primal Essence`;
    const note = result.ok
      ? `${result.message}\nNew balance: **${balanceLabel}**`
      : result.message;
    return jsonResponse(
      buildShopResponse({
        save: updated,
        items: getShopItemsByCurrency(currency),
        currency,
        discountPct: passives.shopDiscountPct,
        page,
        note,
      })
    );
  }

  if (
    customId === 'nav:inventory' ||
    customId.startsWith('inv:tab:') ||
    customId.startsWith('inv:page:')
  ) {
    const parts = customId.split(':');
    const tab: InventoryTab =
      parts[2] === 'tames'
        ? 'tames'
        : parts[2] === 'chibis'
          ? 'chibis'
          : 'cards';
    const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const [cards, tameIds, chibiIds] = await Promise.all([
      getInventoryCards(env.DB, save.save_id),
      getOwnedLicenseIds(env.DB, save.save_id, 'tame'),
      getOwnedLicenseIds(env.DB, save.save_id, 'chibi'),
    ]);
    return jsonResponse(
      buildInventoryResponse({
        save,
        tab,
        cards,
        tameIds,
        chibiIds,
        page,
      })
    );
  }

  if (
    customId.startsWith('inv:redeem:') ||
    customId.startsWith('inv:redeem_ok:')
  ) {
    const cardIndex = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    const invCard = cards[cardIndex];
    if (!invCard) {
      return ephemeralMessage('Card not found in your inventory.');
    }
    const card = getCardByName(invCard.card_name);
    if (!card) {
      return ephemeralMessage(
        `Card \`${invCard.card_name}\` is not mapped in cardDB.json.`
      );
    }
    const quality = save.difficulty_value
      ? calculateQuality(save.difficulty_value)
      : 0;
    const cardType = card.card_type.toLowerCase();
    const specialKind = detectSpecialCardKind(
      card.reward_category,
      card.card_name
    );
    if (specialKind) {
      return jsonResponse(
        buildSpecialCardModal(specialKind, cardIndex, card.card_name)
      );
    }

    if (cardType === 'selector') {
      const pool = getPoolOptionsForCategory(card.reward_category, quality);
      const subCats = getSubCategories(pool);
      if (pool.length > 25 && subCats.length > 1) {
        return jsonResponse(
          buildSelectorCategoryResponse({
            cardName: card.card_name,
            cardIndex,
            subCategories: subCats,
            totalOptions: pool.length,
          })
        );
      }
      return jsonResponse(
        buildSelectorPageResponse({
          cardName: card.card_name,
          cardIndex,
          pool,
          page: 0,
        })
      );
    }

    if (!customId.startsWith('inv:redeem_ok:')) {
      return jsonResponse(
        buildConfirmResponse({
          title: 'Confirm Card Redemption',
          description:
            `Redeem **1× ${card.card_name}** (${card.card_type})?\n` +
            `This card will be consumed from your inventory.`,
          confirmLabel: 'Confirm Redeem',
          confirmCustomId: `inv:redeem_ok:${cardIndex}`,
          cancelCustomId: 'nav:inventory',
        })
      );
    }

    const consumed = await consumeInventoryCard(
      env.DB,
      save.save_id,
      invCard.card_name
    );
    if (!consumed) {
      return ephemeralMessage('You no longer have this card.');
    }

    if (cardType === 'draw') {
      const pool = getPoolOptionsForCategory(card.reward_category, quality);
      const drawn = drawFromPool(pool);
      if (!drawn) {
        return ephemeralMessage('No rewards available for this card.');
      }
      if (drawn.kind === 'tame' || drawn.kind === 'chibi') {
        const res = await grantOrShatterLicense(
          env.DB,
          save.save_id,
          drawn.kind,
          drawn.id,
          drawn.shatterEssence ?? 10
        );
        const summary = res.unlocked
          ? `🆕 Unlocked **${drawn.label}** license!`
          : `✨ Duplicate **${drawn.label}** auto-shattered for **+${res.essenceGained} Primal Essence**!`;
        return jsonResponse(
          buildCardRedeemedResponse({
            cardName: card.card_name,
            summary,
          })
        );
      }
      const code = drawn.code ?? '';
      const vaultEntry = code
        ? await addCodeVaultEntry(
            env.DB,
            save.save_id,
            `${card.card_name}: ${drawn.label}`,
            code
          )
        : undefined;
      return jsonResponse(
        buildCardRedeemedResponse({
          cardName: card.card_name,
          summary: `🎲 Drew **${drawn.label}**!`,
          code: code || undefined,
          vaultId: vaultEntry?.vault_id,
        })
      );
    }

    // Normal card
    const result = redeemNormalCard(card, quality);
    const vaultEntry = result.code
      ? await addCodeVaultEntry(
          env.DB,
          save.save_id,
          result.label,
          result.code
        )
      : undefined;
    return jsonResponse(
      buildCardRedeemedResponse({
        cardName: card.card_name,
        summary: `Redeemed **${card.card_name}**!`,
        code: result.code || undefined,
        vaultId: vaultEntry?.vault_id,
      })
    );
  }

  if (customId.startsWith('card:sel_cat:')) {
    const cardIndex = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
    const subCategory = interaction.data?.values?.[0] ?? 'ALL';
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    const invCard = cards[cardIndex];
    if (!invCard) {
      return ephemeralMessage('Card not found in your inventory.');
    }
    const card = getCardByName(invCard.card_name);
    if (!card) {
      return ephemeralMessage('Card definition not found.');
    }
    const quality = save.difficulty_value
      ? calculateQuality(save.difficulty_value)
      : 0;
    const pool = getPoolOptionsForCategory(card.reward_category, quality);
    return jsonResponse(
      buildSelectorPageResponse({
        cardName: card.card_name,
        cardIndex,
        pool,
        page: 0,
        subCategory,
      })
    );
  }

  if (customId.startsWith('card:sel_page:')) {
    const parts = customId.split(':');
    const cardIndex = Number.parseInt(parts[2] ?? '-1', 10);
    const subCategory = parts[3] ?? 'ALL';
    const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    const invCard = cards[cardIndex];
    if (!invCard) {
      return ephemeralMessage('Card not found in your inventory.');
    }
    const card = getCardByName(invCard.card_name);
    if (!card) {
      return ephemeralMessage('Card definition not found.');
    }
    const quality = save.difficulty_value
      ? calculateQuality(save.difficulty_value)
      : 0;
    const pool = getPoolOptionsForCategory(card.reward_category, quality);
    return jsonResponse(
      buildSelectorPageResponse({
        cardName: card.card_name,
        cardIndex,
        pool,
        page,
        subCategory,
      })
    );
  }

  if (
    customId.startsWith('card:sel_pick:') ||
    customId.startsWith('card:sel_ok:')
  ) {
    const parts = customId.split(':');
    const cardIndex = Number.parseInt(parts[2] ?? '-1', 10);
    const isConfirm = customId.startsWith('card:sel_ok:');
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    const invCard = cards[cardIndex];
    if (!invCard) {
      return ephemeralMessage('Card not found in your inventory.');
    }
    const card = getCardByName(invCard.card_name);
    if (!card) {
      return ephemeralMessage('Card definition not found.');
    }
    const quality = save.difficulty_value
      ? calculateQuality(save.difficulty_value)
      : 0;
    const pool = getPoolOptionsForCategory(card.reward_category, quality);
    const picked = isConfirm
      ? pool[Number.parseInt(parts[3] ?? '-1', 10)]
      : pool.find((o) => o.id === (interaction.data?.values?.[0] ?? ''));
    if (!picked) {
      return ephemeralMessage('Selected reward not found.');
    }
    if (!isConfirm) {
      const poolIndex = pool.findIndex((o) => o.id === picked.id);
      return jsonResponse(
        buildConfirmResponse({
          title: 'Confirm Selector Redemption',
          description:
            `Redeem **1× ${card.card_name}** for **${picked.label}**?\n` +
            `This card will be consumed from your inventory.`,
          confirmLabel: 'Confirm Redeem',
          confirmCustomId: `card:sel_ok:${cardIndex}:${poolIndex}`,
          cancelCustomId: 'nav:inventory',
        })
      );
    }
    const consumed = await consumeInventoryCard(
      env.DB,
      save.save_id,
      invCard.card_name
    );
    if (!consumed) {
      return ephemeralMessage('You no longer have this card.');
    }
    if (picked.kind === 'tame' || picked.kind === 'chibi') {
      const res = await grantOrShatterLicense(
        env.DB,
        save.save_id,
        picked.kind,
        picked.id,
        picked.shatterEssence ?? 10
      );
      const summary = res.unlocked
        ? `🆕 Unlocked **${picked.label}** license!`
        : `✨ Duplicate **${picked.label}** auto-shattered for **+${res.essenceGained} Primal Essence**!`;
      return jsonResponse(
        buildCardRedeemedResponse({
          cardName: card.card_name,
          summary,
        })
      );
    }
    const code = picked.code ?? '';
    const vaultEntry = code
      ? await addCodeVaultEntry(
          env.DB,
          save.save_id,
          `${card.card_name}: ${picked.label}`,
          code
        )
      : undefined;
    return jsonResponse(
      buildCardRedeemedResponse({
        cardName: card.card_name,
        summary: `Selected **${picked.label}**!`,
        code: code || undefined,
        vaultId: vaultEntry?.vault_id,
      })
    );
  }

  return null;
}

export async function handleSpecialCardModal(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (!customId.startsWith('modal:special:')) {
    return null;
  }

  const parts = customId.split(':');
  const kind = parts[2] as SpecialCardKind;
  const cardIndex = Number.parseInt(parts[3] ?? '-1', 10);
  const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
  const cards = await getInventoryCards(env.DB, save.save_id);
  const invCard = cards[cardIndex];
  if (!invCard) {
    return ephemeralMessage('Card not found in your inventory.');
  }
  const fields = new Map<string, string>();
  for (const row of interaction.data?.components ?? []) {
    for (const comp of row.components ?? []) {
      if (comp.custom_id && comp.value !== undefined) {
        fields.set(comp.custom_id, comp.value.trim());
      }
    }
  }
  let code = '';
  if (kind === 'crate') {
    code = buildCrateCommand(
      Number.parseInt(fields.get('skybox_id') ?? '0', 10) || 0
    );
  } else if (kind === 'level_up') {
    code = buildLevelUpCommand(
      fields.get('stat') ?? 'health',
      Number.parseInt(fields.get('levels') ?? '1', 10) || 1
    );
  } else if (kind === 'level_up_aoe') {
    code = buildLevelUpAoeCommand(
      fields.get('stat') ?? 'health',
      Number.parseInt(fields.get('range') ?? '1000', 10) || 1000,
      Number.parseInt(fields.get('levels') ?? '1', 10) || 1
    );
  } else if (kind === 'time') {
    code = buildTimeCommand(fields.get('time_str') ?? '12:00:00');
  } else if (kind === 'horde') {
    const mode =
      (fields.get('mode') ?? 'CRATE').toUpperCase() === 'ELEMENT'
        ? 'ELEMENT'
        : 'CRATE';
    code = buildHordeCommand(
      mode,
      Number.parseInt(fields.get('difficulty') ?? '1', 10) || 1
    );
  }
  const consumed = await consumeInventoryCard(
    env.DB,
    save.save_id,
    invCard.card_name
  );
  if (!consumed) {
    return ephemeralMessage('You no longer have this card.');
  }
  const vaultEntry = await addCodeVaultEntry(
    env.DB,
    save.save_id,
    invCard.card_name,
    code
  );
  return jsonResponse(
    buildCardRedeemedResponse({
      cardName: invCard.card_name,
      summary: `Generated custom command for **${invCard.card_name}**!`,
      code,
      vaultId: vaultEntry.vault_id,
    })
  );
}
