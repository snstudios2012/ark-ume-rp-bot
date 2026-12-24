import type { InventoryCardRow } from '../db/inventory';
import type { SaveSlot } from '../db/saves';
import { getChibiById } from '../game/daily-draft';
import { getTameById } from '../game/starter-draft';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export type InventoryTab = 'cards' | 'tames' | 'chibis';

export function buildInventoryResponse(params: {
  save: SaveSlot;
  tab: InventoryTab;
  cards: InventoryCardRow[];
  tameIds: string[];
  chibiIds: string[];
  page: number;
}) {
  const pageSize = 10;
  let itemLines: string[] = [];

  if (params.tab === 'cards') {
    itemLines = params.cards.map((c) => `• **${c.card_name}** ×${c.quantity}`);
  } else if (params.tab === 'tames') {
    itemLines = params.tameIds.map((id) => {
      const tame = getTameById(id);
      return `• **${tame?.name ?? id}**${tame ? ` (${tame.gameStage} • Rarity ${tame.rarity})` : ''}`;
    });
  } else {
    itemLines = params.chibiIds.map((id) => {
      const chibi = getChibiById(id);
      return `• **${chibi?.name ?? id}**${chibi ? ` (${chibi.rarity})` : ''}`;
    });
  }

  const totalPages = Math.max(1, Math.ceil(itemLines.length / pageSize));
  const safePage = Math.max(0, Math.min(params.page, totalPages - 1));
  const slice = itemLines.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const tabTitle =
    params.tab === 'cards'
      ? `Cards (${params.cards.length})`
      : params.tab === 'tames'
        ? `Tame Licenses (${params.tameIds.length})`
        : `Chibi Licenses (${params.chibiIds.length})`;

  const navButtons: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: params.tab === 'cards' ? 1 : 2,
      label: 'Cards',
      custom_id: 'inv:tab:cards:0',
    },
    {
      type: 2,
      style: params.tab === 'tames' ? 1 : 2,
      label: 'Tames',
      custom_id: 'inv:tab:tames:0',
    },
    {
      type: 2,
      style: params.tab === 'chibis' ? 1 : 2,
      label: 'Chibis',
      custom_id: 'inv:tab:chibis:0',
    },
  ];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `inv:page:${params.tab}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `inv:page:${params.tab}:${safePage + 1}`,
    });
  }

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 🎒 Inventory — ${tabTitle} (Page ${safePage + 1}/${totalPages})\n` +
        `**Evo Coins:** ${params.save.evo_coins.toLocaleString()} | **Primal Essence:** ${params.save.primal_essence.toLocaleString()}\n\n` +
        (slice.length > 0 ? slice.join('\n') : '*Nothing here yet.*'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (params.tab === 'cards' && params.cards.length > 0) {
    const pageCards = params.cards.slice(safePage * pageSize, safePage * pageSize + 5);
    containerComponents.push({
      type: 1,
      components: pageCards.map((c, idx) => ({
        type: 2,
        style: 3,
        label: `Redeem ${c.card_name.slice(0, 14)}`,
        custom_id: `inv:redeem:${safePage * pageSize + idx}:${safePage}`,
      })),
    });
  }

  containerComponents.push(
    {
      type: 1,
      components: navButtons,
    },
    {
      type: 1,
      components: [
        {
          type: 2,
          style: 2,
          label: '← Back to Dashboard',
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
          accent_color: 0x1abc9c,
          components: containerComponents,
        },
      ],
    },
  };
}
