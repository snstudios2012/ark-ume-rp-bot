import type { InventoryCardRow } from '../db/inventory';
import type { DirectTrade, TradeListing } from '../db/trade-hub';
import {
  getCardSellBackValue,
  LICENSE_SELL_BACK_COINS,
} from '../db/trading';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export type TradingTab = 'sell' | 'listings' | 'direct';

export function buildTradingResponse(params: {
  cards: InventoryCardRow[];
  evoCoins: number;
  note?: string;
}) {
  const sellable = params.cards.slice(0, 5);
  const lines =
    sellable.length === 0
      ? ['*No cards available to sell back right now.*']
      : sellable.map((c, i) => {
          const val = getCardSellBackValue(c.card_name);
          return `**${i + 1}. ${c.card_name}** (×${c.quantity}) → Sell for **${val} Evo Coins**`;
        });

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 🤝 Trading Zone — System Sell-Back\n` +
        `Balance: **${params.evoCoins.toLocaleString()} Evo Coins**\n` +
        `*Cards sell back for **50%** of shop Evo Coin cost; Tame/Chibi licenses sell for **${LICENSE_SELL_BACK_COINS} Evo Coins**.*` +
        (params.note ? `\n\n${params.note}` : '') +
        `\n\n` +
        lines.join('\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (sellable.length > 0) {
    containerComponents.push({
      type: 1,
      components: sellable.map((_, i) => ({
        type: 2,
        style: 4,
        label: `Sell #${i + 1}`,
        custom_id: `trade:sell_card:${i}`,
      })),
    });
  }

  containerComponents.push(
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 4,
          label: `Sell License (+${LICENSE_SELL_BACK_COINS} Coins)`,
          custom_id: 'trade:sell_license_menu',
        },
      ],
    },
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 1,
          label: 'System Sell-Back',
          custom_id: 'nav:trading',
        },
        {
          type: 2,
          style: 2,
          label: 'Listings',
          custom_id: 'trade:listings',
        },
        {
          type: 2,
          style: 2,
          label: 'Direct Trades',
          custom_id: 'trade:direct',
        },
        {
          type: 2,
          style: 2,
          label: '← Dashboard',
          custom_id: 'nav:dashboard',
        },
      ],
    }
  );

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe67e22,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildTradeListingsResponse(params: {
  listings: TradeListing[];
  currentUserId: string;
  note?: string;
}) {
  const lines =
    params.listings.length === 0
      ? ['*No open listings yet. Post a **For Sale** or **Looking For** listing!*']
      : params.listings.map((l, i) => {
          const tag = l.listing_type === 'for_sale' ? '🏷️ FOR SALE' : '🔍 LOOKING FOR';
          const price = l.price_coins > 0 ? ` — **${l.price_coins.toLocaleString()} Evo Coins**` : '';
          return `**${i + 1}.** ${tag} • **${l.item_summary}**${price} *(by <@${l.seller_user_id}>)*`;
        });

  const ownListings = params.listings
    .filter((l) => l.seller_user_id === params.currentUserId)
    .slice(0, 5);

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 📋 Trade Hub — Open Listings\n` +
        (params.note ? `${params.note}\n\n` : '') +
        lines.join('\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 3,
          label: 'Post For Sale',
          custom_id: 'trade:post_for_sale',
        },
        {
          type: 2,
          style: 1,
          label: 'Post Looking For',
          custom_id: 'trade:post_looking_for',
        },
      ],
    },
  ];

  if (ownListings.length > 0) {
    containerComponents.push({
      type: 1,
      components: ownListings.map((l) => ({
        type: 2,
        style: 4,
        label: `Close #${l.listing_id}`,
        custom_id: `trade:close_listing:${l.listing_id}`,
      })),
    });
  }

  containerComponents.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 2,
        label: 'System Sell-Back',
        custom_id: 'nav:trading',
      },
      {
        type: 2,
        style: 1,
        label: 'Listings',
        custom_id: 'trade:listings',
      },
      {
        type: 2,
        style: 2,
        label: 'Direct Trades',
        custom_id: 'trade:direct',
      },
      {
        type: 2,
        style: 2,
        label: '← Dashboard',
        custom_id: 'nav:dashboard',
      },
    ],
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x3498db,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildTradeListingModal(listingType: 'for_sale' | 'looking_for') {
  const title =
    listingType === 'for_sale' ? 'Post For Sale Listing' : 'Post Looking For Listing';
  return {
    type: 9,
    data: {
      custom_id: `modal:trade_listing:${listingType}`,
      title,
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'item_summary',
              label: 'Item / License / Card Description',
              style: 1,
              min_length: 2,
              max_length: 100,
              required: true,
              placeholder: 'e.g. Recolor Card x1',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'price_coins',
              label: 'Price in Evo Coins (0 for open offers)',
              style: 1,
              required: false,
              value: '0',
              placeholder: '0',
            },
          ],
        },
      ],
    },
  };
}

export function buildDirectTradesResponse(params: {
  trades: DirectTrade[];
  currentUserId: string;
  note?: string;
}) {
  const lines =
    params.trades.length === 0
      ? ['*No pending direct trades. Start one with **New Trade Offer**!*']
      : params.trades.map((t) => {
          const isIncoming = t.to_user_id === params.currentUserId;
          const dir = isIncoming
            ? `From <@${t.from_user_id}>`
            : `To <@${t.to_user_id}>`;
          return (
            `**#${t.trade_id}** (${dir}) — Offer: **${t.offer_coins} Coins**` +
            (t.offer_card_name ? ` + **${t.offer_card_name}**` : '') +
            ` | Request: **${t.request_coins} Coins**`
          );
        });

  const actionButtons: Array<Record<string, unknown>> = [];
  for (const t of params.trades.slice(0, 2)) {
    if (t.to_user_id === params.currentUserId) {
      actionButtons.push({
        type: 2,
        style: 3,
        label: `Accept #${t.trade_id}`,
        custom_id: `trade:accept:${t.trade_id}`,
      });
    }
    actionButtons.push({
      type: 2,
      style: 4,
      label: `Cancel #${t.trade_id}`,
      custom_id: `trade:cancel:${t.trade_id}`,
    });
  }

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 🔄 Direct Player-to-Player Trades\n` +
        (params.note ? `${params.note}\n\n` : '') +
        lines.join('\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 3,
          label: 'New Trade Offer',
          custom_id: 'trade:new_offer',
        },
      ],
    },
  ];

  if (actionButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: actionButtons.slice(0, 5),
    });
  }

  containerComponents.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 2,
        label: 'System Sell-Back',
        custom_id: 'nav:trading',
      },
      {
        type: 2,
        style: 2,
        label: 'Listings',
        custom_id: 'trade:listings',
      },
      {
        type: 2,
        style: 1,
        label: 'Direct Trades',
        custom_id: 'trade:direct',
      },
      {
        type: 2,
        style: 2,
        label: '← Dashboard',
        custom_id: 'nav:dashboard',
      },
    ],
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x2ecc71,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildTradeUserSelectResponse() {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x2ecc71,
          components: [
            {
              type: 10,
              content:
                `## 🔄 New Direct Trade Offer\nSelect the server member you want to trade with:`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 5, // USER_SELECT
                  custom_id: 'trade:pick_user',
                  placeholder: 'Select a player...',
                  min_values: 1,
                  max_values: 1,
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Back to Direct Trades',
                  custom_id: 'trade:direct',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildDirectTradeOfferModal(targetUserId: string) {
  return {
    type: 9,
    data: {
      custom_id: `modal:trade_offer:${targetUserId}`,
      title: 'Send Trade Offer',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'offer_coins',
              label: 'Evo Coins You Offer',
              style: 1,
              required: true,
              value: '0',
              placeholder: '0',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'request_coins',
              label: 'Evo Coins You Request',
              style: 1,
              required: true,
              value: '0',
              placeholder: '0',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'offer_card_name',
              label: 'Note / Card Name (optional)',
              style: 1,
              required: false,
              placeholder: 'Optional note or card name',
            },
          ],
        },
      ],
    },
  };
}

export function buildSellLicenseSelectResponse(
  options: Array<{ type: 'tame' | 'chibi'; id: string; label: string }>
) {
  const visible = options.slice(0, 25);
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe67e22,
          components: [
            {
              type: 10,
              content:
                `## 🤝 Sell License to System\n` +
                (visible.length > 0
                  ? `Select a Tame or Chibi license to sell for **${LICENSE_SELL_BACK_COINS} Evo Coins**:`
                  : `*You don't own any Tame or Chibi licenses to sell.*`),
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            ...(visible.length > 0
              ? [
                  {
                    type: 1,
                    components: [
                      {
                        type: 3,
                        custom_id: 'trade:sell_license_pick',
                        placeholder: 'Choose a license to sell...',
                        options: visible.map((o) => ({
                          label: o.label.slice(0, 100),
                          value: `${o.type}:${o.id}`,
                          description: `${o.type === 'tame' ? 'Tame' : 'Chibi'} License • +${LICENSE_SELL_BACK_COINS} Evo Coins`,
                        })),
                      },
                    ],
                  },
                ]
              : []),
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Back to Sell-Back',
                  custom_id: 'nav:trading',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
