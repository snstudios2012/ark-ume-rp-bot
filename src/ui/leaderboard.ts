import type { LeaderboardCategory, LeaderboardRow } from '../db/leaderboard';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

const CATEGORY_LABELS: Record<LeaderboardCategory, string> = {
  evo_coins: 'Evo Coins',
  primal_essence: 'Primal Essence',
  streak: 'Daily Streak',
  pursuits: 'Pursuits Completed',
  deaths: 'Most Deaths',
};

export function buildLeaderboardResponse(
  category: LeaderboardCategory,
  rows: LeaderboardRow[]
) {
  const title = CATEGORY_LABELS[category];
  const lines =
    rows.length === 0
      ? ['*No survivors ranked on this server yet.*']
      : rows.map((r, i) => {
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
          const scoreText =
            category === 'streak'
              ? `${r.streak} days (Best: ${r.max_streak})`
              : r.score.toLocaleString();
          return `${medal} <@${r.user_id}> (*${r.name}*) — **${scoreText}**`;
        });

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content: `## 🏆 Server Leaderboard — ${title}\n${lines.join('\n')}`,
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (rows.length > 0) {
    containerComponents.push({
      type: 1,
      components: [
        {
          type: 3, // StringSelect to inspect any player
          custom_id: `lb:inspect:${category}`,
          placeholder: 'Tap a player to view their details...',
          options: rows.slice(0, 10).map((r, i) => ({
            label: `#${i + 1} ${r.name}`.slice(0, 100),
            value: r.user_id,
            description: `View stats for ${r.name}`.slice(0, 100),
          })),
        },
      ],
    });
  }

  containerComponents.push(
    {
      type: 1,
      components: [
        {
          type: 2,
          style: category === 'evo_coins' ? 1 : 2,
          label: 'Coins',
          custom_id: 'lb:cat:evo_coins',
        },
        {
          type: 2,
          style: category === 'primal_essence' ? 1 : 2,
          label: 'Essence',
          custom_id: 'lb:cat:primal_essence',
        },
        {
          type: 2,
          style: category === 'streak' ? 1 : 2,
          label: 'Streak',
          custom_id: 'lb:cat:streak',
        },
        {
          type: 2,
          style: category === 'pursuits' ? 1 : 2,
          label: 'Pursuits',
          custom_id: 'lb:cat:pursuits',
        },
        {
          type: 2,
          style: category === 'deaths' ? 1 : 2,
          label: 'Deaths',
          custom_id: 'lb:cat:deaths',
        },
      ],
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
          accent_color: 0xf1c40f,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildLeaderboardProfileResponse(
  profile: LeaderboardRow,
  returnCategory: LeaderboardCategory
) {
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
                `## 👤 Survivor Profile — <@${profile.user_id}>\n` +
                `**Save Name:** *${profile.name}*\n` +
                `**Evo Coins:** ${profile.evo_coins.toLocaleString()}\n` +
                `**Primal Essence:** ${profile.primal_essence.toLocaleString()}\n` +
                `**Daily Streak:** ${profile.streak} days (Best: ${profile.max_streak})\n` +
                `**Regular Pursuits Completed:** ${profile.pursuits_completed}\n` +
                `**Deaths:** ${profile.death_count} 💀`,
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
                  style: 1,
                  label: '← Back to Leaderboard',
                  custom_id: `lb:cat:${returnCategory}`,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
