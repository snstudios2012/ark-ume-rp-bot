import type { PoolOption } from '../game/cards';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildCardRedeemedResponse(params: {
  cardName: string;
  summary: string;
  code?: string;
  vaultId?: string;
}) {
  const lines = [
    `## ✨ Redeemed: ${params.cardName}`,
    params.summary,
  ];
  if (params.code) {
    lines.push(
      '',
      `*(Discord cannot auto-copy to your clipboard — please copy manually, or tap **Copy Code**.)*`,
      params.code,
      '',
      `*(Backup saved in your **Code Vault** for 24 hours.)*`
    );
  }

  const buttons: Array<Record<string, unknown>> = [];
  if (params.vaultId) {
    buttons.push({
      type: 2,
      style: 3,
      label: 'Copy Code',
      custom_id: `vault:copy:${params.vaultId}`,
    });
    buttons.push({
      type: 2,
      style: 1,
      label: 'Open Code Vault',
      custom_id: 'nav:vault',
    });
  }
  buttons.push({
    type: 2,
    style: 2,
    label: '← Inventory',
    custom_id: 'nav:inventory',
  });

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
              content: lines.join('\n'),
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: buttons,
            },
          ],
        },
      ],
    },
  };
}

export function buildSelectorPageResponse(params: {
  cardName: string;
  cardIndex: number;
  pool: PoolOption[];
  page: number;
}) {
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(params.pool.length / pageSize));
  const safePage = Math.max(0, Math.min(params.page, totalPages - 1));
  const startIdx = safePage * pageSize;
  const slice = params.pool.slice(startIdx, startIdx + pageSize);
  const rangeLabel =
    params.pool.length > 0
      ? `${startIdx + 1}–${startIdx + slice.length} of ${params.pool.length}`
      : '0 of 0';

  const navButtons: Array<Record<string, unknown>> = [];
  if (safePage > 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '« First',
      custom_id: `card:sel_page:${params.cardIndex}:0`,
    });
  }
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `card:sel_page:${params.cardIndex}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `card:sel_page:${params.cardIndex}:${safePage + 1}`,
    });
  }
  if (safePage < totalPages - 2) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Last »',
      custom_id: `card:sel_page:${params.cardIndex}:${totalPages - 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 2,
    label: 'Cancel',
    custom_id: 'nav:inventory',
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x3498db,
          components: [
            {
              type: 10,
              content:
                `## 🎯 Select Reward — ${params.cardName}\n` +
                `Page ${safePage + 1}/${totalPages} • Showing **${rangeLabel}** options *(Discord limits dropdowns to 25 per page)*`,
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
                  type: 3, // StringSelect
                  custom_id: `card:sel_pick:${params.cardIndex}:${safePage}`,
                  placeholder: `Choose reward (${rangeLabel})...`,
                  options: slice.map((o) => ({
                    label: o.label.slice(0, 100),
                    value: o.id,
                    description: o.description.slice(0, 100),
                  })),
                },
              ],
            },
            {
              type: 1,
              components: navButtons,
            },
          ],
        },
      ],
    },
  };
}
