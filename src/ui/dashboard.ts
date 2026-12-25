import type { SaveSlot } from '../db/saves';
import type { ChibiPassivesSummary } from '../game/chibi-passives';
import { calculateMaxWildLevel, calculateQuality } from '../game/quality';
import { getStreakMultiplier } from '../game/streaks';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildDashboardResponse(
  save: SaveSlot,
  username: string,
  isAdmin: boolean,
  responseType: 4 | 7 = 4,
  chibiPassives?: ChibiPassivesSummary
) {
  const row2Components: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: 2,
      label: 'Shop',
      custom_id: 'nav:shop',
    },
    {
      type: 2,
      style: 2,
      label: 'Inventory',
      custom_id: 'nav:inventory',
    },
    {
      type: 2,
      style: 2,
      label: 'Saves',
      custom_id: 'nav:saves',
    },
    {
      type: 2,
      style: 2,
      label: 'Code Vault',
      custom_id: 'nav:vault',
    },
    {
      type: 2,
      style: 2,
      label: 'Leaderboard',
      custom_id: 'nav:leaderboard',
    },
  ];

  const statsLines = [
    `**Active Save:** Slot ${save.slot_number} — *${save.name}*`,
  ];
  if (save.difficulty_value !== null) {
    const quality = calculateQuality(save.difficulty_value);
    const maxWild = calculateMaxWildLevel(save.difficulty_value);
    statsLines.push(
      `**Difficulty:** ${save.difficulty_value} (Max Wild: ${maxWild} | Quality: ${quality})`
    );
  } else {
    statsLines.push(`**Difficulty:** *Not set yet*`);
  }
  const multiplier = getStreakMultiplier(save.streak);
  statsLines.push(
    `**Evo Coins:** ${save.evo_coins.toLocaleString()}`,
    `**Primal Essence:** ${save.primal_essence.toLocaleString()}`,
    `**Daily Streak:** ${save.streak} 🔥 (Best: ${save.max_streak} • ${multiplier}×) | **Deaths:** ${save.death_count} 💀`
  );
  if (chibiPassives) {
    const totalChibis =
      chibiPassives.commonCount +
      chibiPassives.uncommonCount +
      chibiPassives.rareCount +
      chibiPassives.veryRareCount +
      chibiPassives.legendaryCount;
    if (totalChibis > 0) {
      statsLines.push(
        `**Chibi Buffs:** +${chibiPassives.dailyPassiveCoins} Coins/day | +${chibiPassives.coinMultiplierBonusPct}% Mult | -${chibiPassives.shopDiscountPct}% Shop | ${chibiPassives.streakShieldsLeft} Shields | ${chibiPassives.freeRerollsLeft} Rerolls`
      );
    }
  }

  const row1Components: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: 1,
      label: 'Daily Roll',
      custom_id: 'nav:daily_roll',
    },
    {
      type: 2,
      style: 2,
      label: 'Pursuits',
      custom_id: 'nav:pursuits',
    },
    {
      type: 2,
      style: 2,
      label: 'Zoologist',
      custom_id: 'nav:zoologist',
    },
    {
      type: 2,
      style: 2,
      label: 'Trading',
      custom_id: 'nav:trading',
    },
    {
      type: 2,
      style: 4,
      label: 'Death +1',
      custom_id: 'dash:death_plus',
    },
  ];

  const row3Components: Array<Record<string, unknown>> = [];

  if (save.difficulty_value === null) {
    row3Components.push({
      type: 2,
      style: 3,
      label: 'Set Difficulty',
      custom_id: 'onboard:difficulty',
    });
  } else {
    row3Components.push({
      type: 2,
      style: 2,
      label: 'Change Difficulty',
      custom_id: 'onboard:difficulty',
    });
    if (
      save.starter_kit_state === 'pending' ||
      save.starter_kit_state === 'accepted'
    ) {
      row3Components.push({
        type: 2,
        style: 3,
        label: 'Starter Kit',
        custom_id: 'onboard:kit_open',
      });
    } else if (save.starter_draft_completed === 0) {
      row3Components.push({
        type: 2,
        style: 3,
        label: 'Starter Draft',
        custom_id: 'onboard:draft_open',
      });
    }
  }

  if (isAdmin) {
    row3Components.push({
      type: 2,
      style: 4, // Danger/Admin accent
      label: 'Admin',
      custom_id: 'nav:admin',
    });
  }

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10, // TextDisplay
      content: `## 🦖 ARK: UME RP — Survivor Dashboard\nWelcome back, **${username}**!`,
    },
    {
      type: 14, // Separator
      divider: true,
      spacing: 1,
    },
    {
      type: 10, // TextDisplay
      content: statsLines.join('\n'),
    },
    {
      type: 14, // Separator
      divider: true,
      spacing: 1,
    },
    {
      type: 1, // ActionRow 1 (5 buttons max)
      components: row1Components,
    },
    {
      type: 1, // ActionRow 2 (5 buttons max)
      components: row2Components,
    },
  ];

  if (row3Components.length > 0) {
    containerComponents.push({
      type: 1, // ActionRow 3 (Onboarding / Admin)
      components: row3Components,
    });
  }

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17, // Container
          accent_color: 0x2ecc71,
          components: containerComponents,
        },
      ],
    },
  };
}
