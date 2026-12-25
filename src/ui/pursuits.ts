import {
  normalizeCardReward,
  type CalendarPursuitEntry,
  type PursuitEntry,
} from '../game/pursuits';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';
import { formatLocalTimestamp, getNextUtcMidnightIso } from './time';

export function buildPursuitsHubResponse(params: {
  daily: CalendarPursuitEntry | null;
  dailyDone: boolean;
  weekly: PursuitEntry;
  weeklyDone: boolean;
  regularCompletedCount: number;
  regularTotalCount: number;
  nextResetIso?: string;
  freeRerollsLeft?: number;
  note?: string;
}) {
  const nextReset = params.nextResetIso ?? getNextUtcMidnightIso();
  const dailyReward = params.daily
    ? normalizeCardReward(params.daily.reward)
    : null;

  const lines = [
    `## 🎯 Pursuits`,
    `Next daily reset: ${formatLocalTimestamp(nextReset, 'f')} (${formatLocalTimestamp(nextReset, 'R')})`,
    '',
    params.daily
      ? `**Today's Daily Pursuit** ${params.dailyDone ? '✅' : '⏳'}\n` +
        `└ ${params.daily.pursuit_name}\n` +
        `└ Reward: **${params.daily.evo_coins} Evo Coins** (multiplied by Daily Streak & Chibi Buffs)${dailyReward ? ` + **${dailyReward}**` : ''}`
      : `**Today's Daily Pursuit:** *None scheduled*`,
    '',
    `**Weekly Pursuit** ${params.weeklyDone ? '✅' : '⏳'}\n` +
      `└ ${params.weekly.pursuit_name}\n` +
      `└ Reward: **Blueprint Selector Card**`,
    '',
    `**Regular Pursuits (One-Time):** ${params.regularCompletedCount}/${params.regularTotalCount} completed`,
  ];

  if (params.note) {
    lines.push('', params.note);
  }

  const row1: Array<Record<string, unknown>> = [];
  if (params.daily && !params.dailyDone) {
    row1.push({
      type: 2,
      style: 3,
      label: 'Complete Daily',
      custom_id: 'pursuit:daily_complete',
    });
    if ((params.freeRerollsLeft ?? 0) > 0) {
      row1.push({
        type: 2,
        style: 2,
        label: `🎲 Reroll (${params.freeRerollsLeft})`,
        custom_id: 'pursuit:daily_reroll',
      });
    }
  }
  if (!params.weeklyDone) {
    row1.push({
      type: 2,
      style: 1,
      label: 'Complete Weekly',
      custom_id: 'pursuit:weekly_complete',
    });
  }
  row1.push({
    type: 2,
    style: 2,
    label: 'Regular Pursuits',
    custom_id: 'pursuit:regular:0',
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
              content: lines.join('\n'),
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: row1,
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
            },
          ],
        },
      ],
    },
  };
}

export function buildRegularPursuitsResponse(
  pursuits: PursuitEntry[],
  completedKeys: Set<string>,
  page: number,
  note?: string,
  mode: 'active' | 'done' = 'active',
  category = 'ALL',
  categories: string[] = []
) {
  const filtered = pursuits.filter((p) => {
    const done = completedKeys.has(`regular:${p.pursuit_id}`);
    if (mode === 'active' && done) return false;
    if (mode === 'done' && !done) return false;
    if (category !== 'ALL' && p.category !== category) return false;
    return true;
  });

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const lines =
    slice.length === 0
      ? [
          mode === 'active'
            ? '*No incomplete pursuits in this category! 🎉*'
            : '*No completed pursuits in this category yet.*',
        ]
      : slice.map((p) => {
          const done = completedKeys.has(`regular:${p.pursuit_id}`);
          const card = normalizeCardReward(p.card_reward);
          return (
            `${done ? '✅' : '⬜'} **${p.pursuit_id}** [${p.category}]: ${p.pursuit_name}\n` +
            `└ Reward: **${p.coin_reward} Evo Coins**${card ? ` + **${card}**` : ''} *(no streak multiplier)*`
          );
        });

  const completeButtons = slice
    .filter((p) => !completedKeys.has(`regular:${p.pursuit_id}`))
    .map((p) => ({
      type: 2,
      style: 3,
      label: `Claim ${p.pursuit_id}`,
      custom_id: `pursuit:reg_done:${p.pursuit_id}:${mode}:${category}:${safePage}`,
    }));

  const navButtons: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: mode === 'active' ? 1 : 2,
      label: 'Incomplete',
      custom_id: `pursuit:reg:active:${category}:0`,
    },
    {
      type: 2,
      style: mode === 'done' ? 1 : 2,
      label: 'Completed',
      custom_id: `pursuit:reg:done:${category}:0`,
    },
  ];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `pursuit:reg:${mode}:${category}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `pursuit:reg:${mode}:${category}:${safePage + 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 2,
    label: '← Pursuits',
    custom_id: 'nav:pursuits',
  });

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 📜 Regular Pursuits — ${mode === 'active' ? 'Incomplete' : 'Completed'} • ${category} (Page ${safePage + 1}/${totalPages})\n` +
        (note ? `${note}\n\n` : '') +
        lines.join('\n\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (categories.length > 0) {
    containerComponents.push({
      type: 1,
      components: [
        {
          type: 3, // StringSelect
          custom_id: `pursuit:reg_cat:${mode}`,
          placeholder: 'Filter by category...',
          options: [
            { label: 'All Categories', value: 'ALL', default: category === 'ALL' },
            ...categories.slice(0, 24).map((cat) => ({
              label: cat,
              value: cat,
              default: category === cat,
            })),
          ],
        },
      ],
    });
  }

  if (completeButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: completeButtons,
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
          accent_color: 0x2ecc71,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildMonthlyCalendarResponse(
  entries: CalendarPursuitEntry[],
  page: number
) {
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = entries.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const lines = slice.map((e) => {
    const reward = normalizeCardReward(e.reward);
    return `**${e.date}** — ${e.pursuit_name} (*${e.evo_coins} Coins${reward ? ` + ${reward}` : ''}*)`;
  });

  const navButtons: Array<Record<string, unknown>> = [];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `pursuit:calendar:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `pursuit:calendar:${safePage + 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 1,
    label: '← Pursuits',
    custom_id: 'nav:pursuits',
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x9b59b6,
          components: [
            {
              type: 10,
              content:
                `## 📅 Monthly Daily Pursuits Calendar (Page ${safePage + 1}/${totalPages})\n` +
                (lines.length > 0 ? lines.join('\n') : '*No entries for this month.*'),
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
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
