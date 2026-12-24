import type { SaveSlot } from '../db/saves';
import {
  getDiscountedCost,
  type ShopCurrency,
  type ShopItem,
} from '../game/shop';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildShopResponse(params: {
  save: SaveSlot;
  items: ShopItem[];
  currency: ShopCurrency;
  discountPct: number;
  page: number;
  note?: string;
}) {
  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(params.items.length / pageSize));
  const safePage = Math.max(0, Math.min(params.page, totalPages - 1));
  const slice = params.items.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const isCoins = params.currency === 'evo_coins';
  const currencyLabel = isCoins ? 'Evo Coins' : 'Primal Essence';
  const balance = isCoins ? params.save.evo_coins : params.save.primal_essence;

  const lines = slice.map((item, idx) => {
    const finalCost = getDiscountedCost(item.cost, params.discountPct);
    const priceText =
      params.discountPct > 0
        ? `~~${item.cost}~~ **${finalCost}** ${currencyLabel} (-${params.discountPct}%)`
        : `**${finalCost}** ${currencyLabel}`;
    return `**${idx + 1}. ${item.name}** [${item.category}] — ${priceText}`;
  });

  const buyButtons = slice.map((item, idx) => ({
    type: 2,
    style: 3,
    label: `Buy #${idx + 1}`,
    custom_id: `shop:buy:${item.id}:${params.currency}:${safePage}`,
  }));

  const navButtons: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: isCoins ? 1 : 2,
      label: 'Evo Coins',
      custom_id: 'shop:tab:evo_coins:0',
    },
    {
      type: 2,
      style: !isCoins ? 1 : 2,
      label: 'Primal Essence',
      custom_id: 'shop:tab:primal_essence:0',
    },
  ];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `shop:page:${params.currency}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `shop:page:${params.currency}:${safePage + 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 2,
    label: '← Dashboard',
    custom_id: 'nav:dashboard',
  });

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 🛒 Shop — ${currencyLabel} (Page ${safePage + 1}/${totalPages})\n` +
        `Balance: **${balance.toLocaleString()} ${currencyLabel}**` +
        (params.discountPct > 0
          ? ` | Rare Chibi Discount: **-${params.discountPct}%**`
          : '') +
        (params.note ? `\n\n${params.note}` : '') +
        `\n\n` +
        (lines.length > 0 ? lines.join('\n') : '*No items available.*'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (buyButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: buyButtons,
    });
  }

  containerComponents.push({
    type: 1,
    components: navButtons,
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: isCoins ? 0xf1c40f : 0x9b59b6,
          components: containerComponents,
        },
      ],
    },
  };
}
