import type { InventoryCardRow } from '../db/inventory';
import {
  getCardSellBackValue,
  LICENSE_SELL_BACK_COINS,
} from '../db/trading';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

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
      components: sellable.map((c, i) => ({
        type: 2,
        style: 4,
        label: `Sell #${i + 1}`,
        custom_id: `trade:sell_card:${i}`,
      })),
    });
  }

  containerComponents.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 1,
        label: '← Back to Dashboard',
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
          accent_color: 0xe67e22,
          components: containerComponents,
        },
      ],
    },
  };
}
