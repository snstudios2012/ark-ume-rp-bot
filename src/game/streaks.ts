/**
 * Streak multiplier milestones from FINAL_RULESHEET.md §5:
 * Day 1-7:   1x
 * Day 8-21:  2x
 * Day 22-45: 3x
 * Day 46-90: 4x
 * Day 91-150: 5x
 * Day 151-240: 6x
 * Day 241-365+: 7x (Cap)
 */
export function getStreakMultiplier(streakDays: number): number {
  if (streakDays >= 241) return 7;
  if (streakDays >= 151) return 6;
  if (streakDays >= 91) return 5;
  if (streakDays >= 46) return 4;
  if (streakDays >= 22) return 3;
  if (streakDays >= 8) return 2;
  return 1;
}

export function didStreakMultiplierUpgrade(
  previousStreak: number,
  newStreak: number
): { upgraded: boolean; previousMultiplier: number; newMultiplier: number } {
  const previousMultiplier = getStreakMultiplier(previousStreak);
  const newMultiplier = getStreakMultiplier(newStreak);
  return {
    upgraded: newMultiplier > previousMultiplier,
    previousMultiplier,
    newMultiplier,
  };
}
