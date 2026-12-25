export interface TradeListing {
  listing_id: string;
  guild_id: string;
  seller_user_id: string;
  seller_save_id: string;
  listing_type: 'for_sale' | 'looking_for';
  item_summary: string;
  price_coins: number;
  status: 'open' | 'closed';
  created_at: string;
}

export interface DirectTrade {
  trade_id: string;
  guild_id: string;
  from_user_id: string;
  from_save_id: string;
  to_user_id: string;
  offer_coins: number;
  offer_card_name: string | null;
  request_coins: number;
  status: 'pending' | 'accepted' | 'cancelled';
  created_at: string;
}

export async function getOpenListings(
  db: D1Database,
  guildId: string,
  listingType?: 'for_sale' | 'looking_for'
): Promise<TradeListing[]> {
  if (listingType) {
    const res = await db
      .prepare(
        `SELECT * FROM trade_listings
         WHERE guild_id = ?1 AND status = 'open' AND listing_type = ?2
         ORDER BY created_at DESC LIMIT 10`
      )
      .bind(guildId, listingType)
      .all<TradeListing>();
    return res.results ?? [];
  }
  const res = await db
    .prepare(
      `SELECT * FROM trade_listings
       WHERE guild_id = ?1 AND status = 'open'
       ORDER BY created_at DESC LIMIT 10`
    )
    .bind(guildId)
    .all<TradeListing>();
  return res.results ?? [];
}

export async function createTradeListing(
  db: D1Database,
  guildId: string,
  sellerUserId: string,
  sellerSaveId: string,
  listingType: 'for_sale' | 'looking_for',
  itemSummary: string,
  priceCoins: number
): Promise<TradeListing> {
  const listingId = crypto.randomUUID().slice(0, 8);
  const cleanSummary = itemSummary.trim().slice(0, 120);
  const price = Math.max(0, Math.round(priceCoins));

  await db
    .prepare(
      `INSERT INTO trade_listings (listing_id, guild_id, seller_user_id, seller_save_id, listing_type, item_summary, price_coins)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(listingId, guildId, sellerUserId, sellerSaveId, listingType, cleanSummary, price)
    .run();

  return {
    listing_id: listingId,
    guild_id: guildId,
    seller_user_id: sellerUserId,
    seller_save_id: sellerSaveId,
    listing_type: listingType,
    item_summary: cleanSummary,
    price_coins: price,
    status: 'open',
    created_at: new Date().toISOString(),
  };
}

export async function closeTradeListing(
  db: D1Database,
  guildId: string,
  userId: string,
  listingId: string
): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE trade_listings SET status = 'closed'
       WHERE listing_id = ?1 AND guild_id = ?2 AND seller_user_id = ?3 AND status = 'open'`
    )
    .bind(listingId, guildId, userId)
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function createDirectTrade(
  db: D1Database,
  guildId: string,
  fromUserId: string,
  fromSaveId: string,
  toUserId: string,
  offerCoins: number,
  requestCoins: number,
  offerCardName?: string | null
): Promise<DirectTrade> {
  const tradeId = crypto.randomUUID().slice(0, 8);
  const offer = Math.max(0, Math.round(offerCoins));
  const req = Math.max(0, Math.round(requestCoins));
  const card = offerCardName?.trim() || null;

  await db
    .prepare(
      `INSERT INTO direct_trades (trade_id, guild_id, from_user_id, from_save_id, to_user_id, offer_coins, offer_card_name, request_coins)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    )
    .bind(tradeId, guildId, fromUserId, fromSaveId, toUserId, offer, card, req)
    .run();

  return {
    trade_id: tradeId,
    guild_id: guildId,
    from_user_id: fromUserId,
    from_save_id: fromSaveId,
    to_user_id: toUserId,
    offer_coins: offer,
    offer_card_name: card,
    request_coins: req,
    status: 'pending',
    created_at: new Date().toISOString(),
  };
}

export async function getPendingDirectTrades(
  db: D1Database,
  guildId: string,
  userId: string
): Promise<DirectTrade[]> {
  const res = await db
    .prepare(
      `SELECT * FROM direct_trades
       WHERE guild_id = ?1 AND status = 'pending'
         AND (to_user_id = ?2 OR from_user_id = ?2)
       ORDER BY created_at DESC LIMIT 10`
    )
    .bind(guildId, userId)
    .all<DirectTrade>();
  return res.results ?? [];
}

export async function acceptDirectTrade(
  db: D1Database,
  guildId: string,
  tradeId: string,
  acceptingUserId: string,
  acceptingSaveId: string
): Promise<{ ok: boolean; message: string }> {
  const trade = await db
    .prepare(
      `SELECT * FROM direct_trades
       WHERE trade_id = ?1 AND guild_id = ?2 AND status = 'pending'`
    )
    .bind(tradeId, guildId)
    .first<DirectTrade>();

  if (!trade) {
    return { ok: false, message: 'Trade offer not found or already closed.' };
  }
  if (trade.to_user_id !== acceptingUserId) {
    return { ok: false, message: 'Only the recipient can accept this trade.' };
  }

  const fromSave = await db
    .prepare(`SELECT evo_coins FROM saves WHERE save_id = ?1`)
    .bind(trade.from_save_id)
    .first<{ evo_coins: number }>();
  const toSave = await db
    .prepare(`SELECT evo_coins FROM saves WHERE save_id = ?1`)
    .bind(acceptingSaveId)
    .first<{ evo_coins: number }>();

  if (!fromSave || fromSave.evo_coins < trade.offer_coins) {
    return { ok: false, message: 'Sender no longer has enough Evo Coins.' };
  }
  if (!toSave || toSave.evo_coins < trade.request_coins) {
    return { ok: false, message: 'You do not have enough Evo Coins for this trade.' };
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(`UPDATE direct_trades SET status = 'accepted' WHERE trade_id = ?1`)
      .bind(tradeId),
  ];

  if (trade.offer_coins > 0) {
    statements.push(
      db
        .prepare(`UPDATE saves SET evo_coins = evo_coins - ?1 WHERE save_id = ?2`)
        .bind(trade.offer_coins, trade.from_save_id),
      db
        .prepare(`UPDATE saves SET evo_coins = evo_coins + ?1 WHERE save_id = ?2`)
        .bind(trade.offer_coins, acceptingSaveId)
    );
  }
  if (trade.request_coins > 0) {
    statements.push(
      db
        .prepare(`UPDATE saves SET evo_coins = evo_coins - ?1 WHERE save_id = ?2`)
        .bind(trade.request_coins, acceptingSaveId),
      db
        .prepare(`UPDATE saves SET evo_coins = evo_coins + ?1 WHERE save_id = ?2`)
        .bind(trade.request_coins, trade.from_save_id)
    );
  }

  await db.batch(statements);
  return { ok: true, message: `✅ Trade **#${tradeId}** completed!` };
}

export async function cancelDirectTrade(
  db: D1Database,
  guildId: string,
  tradeId: string,
  userId: string
): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE direct_trades SET status = 'cancelled'
       WHERE trade_id = ?1 AND guild_id = ?2 AND status = 'pending'
         AND (from_user_id = ?3 OR to_user_id = ?3)`
    )
    .bind(tradeId, guildId, userId)
    .run();
  return (res.meta.changes ?? 0) > 0;
}
