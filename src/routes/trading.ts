import { getInventoryCards, getOwnedLicenseIds } from '../db/inventory';
import { getOrCreateDefaultSave } from '../db/saves';
import {
  acceptDirectTrade,
  cancelDirectTrade,
  closeTradeListing,
  createDirectTrade,
  createTradeListing,
  getOpenListings,
  getPendingDirectTrades,
} from '../db/trade-hub';
import { sellCardToSystem, sellLicenseToSystem } from '../db/trading';
import { getChibiById } from '../game/daily-draft';
import { getTameById } from '../game/starter-draft';
import {
  buildDirectTradeOfferModal,
  buildDirectTradesResponse,
  buildSellLicenseSelectResponse,
  buildTradeListingModal,
  buildTradeListingsResponse,
  buildTradeUserSelectResponse,
  buildTradingResponse,
} from '../ui/trading';
import { buildConfirmResponse } from '../ui/confirm';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleTradingComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'nav:trading') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    return jsonResponse(
      buildTradingResponse({
        cards,
        evoCoins: save.evo_coins,
      })
    );
  }

  if (customId.startsWith('trade:sell_card:')) {
    const idx = Number.parseInt(customId.split(':')[2] ?? '-1', 10);
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const cards = await getInventoryCards(env.DB, save.save_id);
    const target = cards[idx];
    if (!target) {
      return ephemeralMessage('Card not found.');
    }
    const result = await sellCardToSystem(
      env.DB,
      save.save_id,
      target.card_name
    );
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const updatedCards = await getInventoryCards(env.DB, updated.save_id);
    return jsonResponse(
      buildTradingResponse({
        cards: updatedCards,
        evoCoins: updated.evo_coins,
        note: result.message,
      })
    );
  }

  if (customId === 'trade:sell_license_menu') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const [tameIds, chibiIds] = await Promise.all([
      getOwnedLicenseIds(env.DB, save.save_id, 'tame'),
      getOwnedLicenseIds(env.DB, save.save_id, 'chibi'),
    ]);
    const options = [
      ...tameIds.map((id) => ({
        type: 'tame' as const,
        id,
        label: getTameById(id)?.name ?? id,
      })),
      ...chibiIds.map((id) => ({
        type: 'chibi' as const,
        id,
        label: getChibiById(id)?.name ?? id,
      })),
    ];
    return jsonResponse(buildSellLicenseSelectResponse(options));
  }

  if (customId === 'trade:sell_license_pick') {
    const raw = interaction.data?.values?.[0] ?? '';
    const [licType, ...rest] = raw.split(':');
    const itemId = rest.join(':');
    if ((licType !== 'tame' && licType !== 'chibi') || !itemId) {
      return ephemeralMessage('Invalid license selected.');
    }
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const result = await sellLicenseToSystem(
      env.DB,
      save.save_id,
      licType,
      itemId
    );
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const updatedCards = await getInventoryCards(env.DB, updated.save_id);
    return jsonResponse(
      buildTradingResponse({
        cards: updatedCards,
        evoCoins: updated.evo_coins,
        note: result.message,
      })
    );
  }

  if (customId === 'trade:listings') {
    const listings = await getOpenListings(env.DB, guildId);
    return jsonResponse(
      buildTradeListingsResponse({ listings, currentUserId: user.id })
    );
  }

  if (customId === 'trade:post_for_sale') {
    return jsonResponse(buildTradeListingModal('for_sale'));
  }

  if (customId === 'trade:post_looking_for') {
    return jsonResponse(buildTradeListingModal('looking_for'));
  }

  if (customId.startsWith('trade:close_listing:')) {
    const listingId = customId.split(':')[2] ?? '';
    await closeTradeListing(env.DB, guildId, user.id, listingId);
    const listings = await getOpenListings(env.DB, guildId);
    return jsonResponse(
      buildTradeListingsResponse({
        listings,
        currentUserId: user.id,
        note: `✅ Closed listing **#${listingId}**.`,
      })
    );
  }

  if (customId === 'trade:direct') {
    const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
    return jsonResponse(
      buildDirectTradesResponse({ trades, currentUserId: user.id })
    );
  }

  if (customId === 'trade:new_offer') {
    return jsonResponse(buildTradeUserSelectResponse());
  }

  if (customId === 'trade:pick_user') {
    const targetUserId = interaction.data?.values?.[0] ?? '';
    if (!targetUserId || targetUserId === user.id) {
      return ephemeralMessage('Please select another player to trade with.');
    }
    return jsonResponse(buildDirectTradeOfferModal(targetUserId));
  }

  if (customId.startsWith('trade:accept:')) {
    const tradeId = customId.split(':')[2] ?? '';
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const res = await acceptDirectTrade(
      env.DB,
      guildId,
      tradeId,
      user.id,
      save.save_id
    );
    const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
    return jsonResponse(
      buildDirectTradesResponse({
        trades,
        currentUserId: user.id,
        note: res.message,
      })
    );
  }

  if (customId.startsWith('trade:cancel:')) {
    const tradeId = customId.split(':')[2] ?? '';
    await cancelDirectTrade(env.DB, guildId, tradeId, user.id);
    const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
    return jsonResponse(
      buildDirectTradesResponse({
        trades,
        currentUserId: user.id,
        note: `Cancelled trade **#${tradeId}**.`,
      })
    );
  }

  return null;
}

export async function handleTradingModal(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId.startsWith('modal:trade_listing:')) {
    const listingType =
      customId.split(':')[2] === 'looking_for' ? 'looking_for' : 'for_sale';
    const fields = new Map<string, string>();
    for (const row of interaction.data?.components ?? []) {
      for (const comp of row.components ?? []) {
        if (comp.custom_id && comp.value !== undefined) {
          fields.set(comp.custom_id, comp.value.trim());
        }
      }
    }
    const summary = fields.get('item_summary') ?? '';
    const price = Number.parseInt(fields.get('price_coins') ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    await createTradeListing(
      env.DB,
      guildId,
      user.id,
      save.save_id,
      listingType,
      summary,
      price
    );
    const listings = await getOpenListings(env.DB, guildId);
    return jsonResponse(
      buildTradeListingsResponse({
        listings,
        currentUserId: user.id,
        note: `✅ Posted **${listingType === 'for_sale' ? 'For Sale' : 'Looking For'}** listing!`,
      })
    );
  }

  if (customId.startsWith('modal:trade_offer:')) {
    const targetUserId = customId.split(':')[2] ?? '';
    const fields = new Map<string, string>();
    for (const row of interaction.data?.components ?? []) {
      for (const comp of row.components ?? []) {
        if (comp.custom_id && comp.value !== undefined) {
          fields.set(comp.custom_id, comp.value.trim());
        }
      }
    }
    const offerCoins = Number.parseInt(fields.get('offer_coins') ?? '0', 10) || 0;
    const requestCoins =
      Number.parseInt(fields.get('request_coins') ?? '0', 10) || 0;
    const noteCard = fields.get('offer_card_name') || null;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const trade = await createDirectTrade(
      env.DB,
      guildId,
      user.id,
      save.save_id,
      targetUserId,
      offerCoins,
      requestCoins,
      noteCard
    );
    const trades = await getPendingDirectTrades(env.DB, guildId, user.id);
    return jsonResponse(
      buildDirectTradesResponse({
        trades,
        currentUserId: user.id,
        note: `✅ Sent trade offer **#${trade.trade_id}** to <@${targetUserId}>.`,
      })
    );
  }

  return null;
}
