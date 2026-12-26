import type { SaveSlot } from '../db/saves';
import type { ChibiPassivesSummary } from '../game/chibi-passives';
import { calculateMaxWildLevel, calculateQuality } from '../game/quality';
import { getStreakMultiplier } from '../game/streaks';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function isOnboardingComplete(save: SaveSlot): boolean {
  const diffDone = save.difficulty_value !== null;
  const kitDone =
    save.starter_kit_state === 'completed' ||
    save.starter_kit_state === 'denied';
  const draftDone = save.starter_draft_completed === 1;
  return diffDone && kitDone && draftDone;
}

export function buildOnboardingGateResponse(
  save: SaveSlot,
  username: string,
  responseType: 4 | 7 = 4
) {
  const diffDone = save.difficulty_value !== null;
  const kitDone =
    save.starter_kit_state === 'completed' ||
    save.starter_kit_state === 'denied';
  const draftDone = save.starter_draft_completed === 1;

  const kitLabel =
    save.starter_kit_state === 'completed'
      ? 'Claimed'
      : save.starter_kit_state === 'denied'
        ? 'Denied'
        : 'Pending';

  const lines = [
    `## 🦖 ARK: UME RP — New Survivor Setup`,
    `Welcome, **${username}**! Complete these 3 quick steps for **Slot ${save.slot_number} (${save.name})** to unlock your dashboard:`,
    '',
    `${diffDone ? '✅' : '1️⃣'} **Difficulty:** ${diffDone ? `${save.difficulty_value} (Max Wild: ${calculateMaxWildLevel(save.difficulty_value!)} | Quality: ${calculateQuality(save.difficulty_value!)})` : '*Not set yet*'}`,
    `${kitDone ? '✅' : '2️⃣'} **Starter Kit:** *${kitLabel}*`,
    `${draftDone ? '✅' : '3️⃣'} **Starter Draft Roll:** ${draftDone ? 'Completed' : '*Pick 5 starter tames from 25*'}`,
  ];

  const row1: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: diffDone ? 2 : 3,
      label: diffDone ? 'Change Difficulty' : '1. Set Difficulty',
      custom_id: 'onboard:difficulty',
    },
    {
      type: 2,
      style: kitDone ? 2 : diffDone ? 3 : 2,
      label: kitDone ? `Kit: ${kitLabel}` : '2. Starter Kit',
      custom_id: 'onboard:kit_open',
      disabled: kitDone || !diffDone,
    },
    {
      type: 2,
      style: draftDone ? 2 : diffDone && kitDone ? 3 : 2,
      label: draftDone ? 'Draft Done' : '3. Starter Draft',
      custom_id: 'onboard:draft_open',
      disabled: draftDone || !diffDone || !kitDone,
    },
    {
      type: 2,
      style: 2,
      label: 'Rename Save',
      custom_id: `save:rename:${save.save_id}`,
    },
    {
      type: 2,
      style: 2,
      label: 'Saves',
      custom_id: 'nav:saves',
    },
  ];

  return {
    type: responseType,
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
              components: row1,
            },
          ],
        },
      ],
    },
  };
}

export function buildDashboardResponse(
  save: SaveSlot,
  username: string,
  _isAdmin: boolean,
  responseType: 4 | 7 = 4,
  chibiPassives?: ChibiPassivesSummary
) {
  if (!isOnboardingComplete(save)) {
    return buildOnboardingGateResponse(save, username, responseType);
  }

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
    } else {
      statsLines.push(
        `**Chibi Buffs:** *None yet — unlock Chibis in Daily Roll*`
      );
    }
  } else {
    statsLines.push(`**Chibi Buffs:** *None yet — unlock Chibis in Daily Roll*`);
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
      label: 'Code Vault',
      custom_id: 'nav:vault',
    },
    {
      type: 2,
      style: 2,
      label: 'Leaderboard',
      custom_id: 'nav:leaderboard',
    },
    {
      type: 2,
      style: 2,
      label: 'Settings',
      custom_id: 'nav:settings',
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
  } else if (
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

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content: `## 🦖 ARK: UME RP — Survivor Dashboard\nWelcome back, **${username}**!`,
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 10,
      content: statsLines.join('\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 1,
      components: row1Components,
    },
    {
      type: 1,
      components: row2Components,
    },
  ];

  if (row3Components.length > 0) {
    containerComponents.push({
      type: 1,
      components: row3Components,
    });
  }

  return {
    type: responseType,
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
