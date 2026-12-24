/**
 * Universal Quality formula from FINAL_RULESHEET.md §2:
 * Quality = ln(DifficultyValue^2)
 */
export function calculateQuality(difficultyValue: number): number {
  if (!Number.isFinite(difficultyValue) || difficultyValue <= 0) {
    throw new Error('Difficulty value must be a positive number.');
  }
  const raw = Math.log(difficultyValue * difficultyValue);
  return Math.max(0, Number(raw.toFixed(2)));
}

/**
 * Max wild spawn cap / starter tame level:
 * DifficultyValue * 25
 */
export function calculateMaxWildLevel(difficultyValue: number): number {
  if (!Number.isFinite(difficultyValue) || difficultyValue <= 0) {
    throw new Error('Difficulty value must be a positive number.');
  }
  return Math.round(difficultyValue * 25);
}
