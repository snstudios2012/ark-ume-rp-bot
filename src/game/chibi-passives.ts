import { getChibiById } from './daily-draft';

export interface ChibiPassivesSummary {
  commonCount: number;
  uncommonCount: number;
  rareCount: number;
  veryRareCount: number;
  legendaryCount: number;
  dailyPassiveCoins: number;
  coinMultiplierBonusPct: number;
  shopDiscountPct: number;
  streakShieldsTotal: number;
  freeRerollsTotal: number;
  streakShieldsLeft: number;
  freeRerollsLeft: number;
}

/**
 * Per-owned-license Chibi Passives from FINAL_RULESHEET.md §4:
 * - Common:    +1 Evo Coin passive daily generation per license
 * - Uncommon:  +0.5% coin multiplier boost per license
 * - Rare:      1% Shop discount per license
 * - Very Rare: +1 day Streak Shield per license
 * - Legendary: +1 free Reroll per license
 */
export function calculateChibiPassives(
  ownedChibiIds: string[],
  streakShieldsUsed = 0,
  freeRerollsUsed = 0
): ChibiPassivesSummary {
  let commonCount = 0;
  let uncommonCount = 0;
  let rareCount = 0;
  let veryRareCount = 0;
  let legendaryCount = 0;

  for (const id of ownedChibiIds) {
    const chibi = getChibiById(id);
    if (!chibi) continue;
    switch (chibi.rarity.toLowerCase()) {
      case 'common':
        commonCount++;
        break;
      case 'uncommon':
        uncommonCount++;
        break;
      case 'rare':
        rareCount++;
        break;
      case 'very rare':
        veryRareCount++;
        break;
      case 'legendary':
        legendaryCount++;
        break;
    }
  }

  return {
    commonCount,
    uncommonCount,
    rareCount,
    veryRareCount,
    legendaryCount,
    dailyPassiveCoins: commonCount,
    coinMultiplierBonusPct: Number((uncommonCount * 0.5).toFixed(1)),
    shopDiscountPct: rareCount,
    streakShieldsTotal: veryRareCount,
    freeRerollsTotal: legendaryCount,
    streakShieldsLeft: Math.max(0, veryRareCount - streakShieldsUsed),
    freeRerollsLeft: Math.max(0, legendaryCount - freeRerollsUsed),
  };
}
