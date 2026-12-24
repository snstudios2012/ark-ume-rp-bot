/**
 * Auto-Shatter Primal Essence yields when a duplicate Tame or Chibi license is picked.
 * Based on FINAL_RULESHEET.md §3.
 */
export function getTameShatterEssence(rarity: number): number {
  if (rarity >= 5) return 50;
  if (rarity === 4) return 35;
  if (rarity === 3) return 25;
  if (rarity === 2) return 15;
  return 10;
}

export function getChibiShatterEssence(rarity: string): number {
  const normalized = rarity.toLowerCase();
  if (normalized === 'legendary') return 50;
  if (normalized === 'very rare') return 35;
  if (normalized === 'rare') return 25;
  if (normalized === 'uncommon') return 15;
  return 10;
}
