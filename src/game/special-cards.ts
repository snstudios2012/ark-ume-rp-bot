/**
 * Special Card Input command builders from FINAL_RULESHEET.md §9:
 * - Crate (Skybox ID 0-7)
 * - Level UP (stat + levels)
 * - Level Up AOE (stat + range 500-5000 step 500 + levels)
 * - Time (hh:mm:ss)
 * - Horde (CRATE/ELEMENT + difficulty 1-4)
 */
export function buildCrateCommand(skyboxId: number): string {
  const clamped = Math.max(0, Math.min(7, Math.round(skyboxId)));
  return `cheat StartSpaceCrate ${clamped}`;
}

export function buildLevelUpCommand(stat: string, levels: number): string {
  const cleanStat = stat.trim().toLowerCase() || 'health';
  const lvl = Math.max(1, Math.round(levels));
  return `cheat addexperience ${lvl * 1000} 0 1 | levelup ${cleanStat} ${lvl}`;
}

export function buildLevelUpAoeCommand(
  stat: string,
  range: number,
  levels: number
): string {
  const cleanStat = stat.trim().toLowerCase() || 'health';
  const clampedRange = Math.max(500, Math.min(5000, Math.round(range / 500) * 500));
  const lvl = Math.max(1, Math.round(levels));
  return `cheat levelupaoe ${cleanStat} ${clampedRange} ${lvl}`;
}

export function buildTimeCommand(hhmmss: string): string {
  const clean = hhmmss.trim();
  if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(clean)) {
    throw new Error('Time must be in HH:MM:SS format (e.g. 12:00:00).');
  }
  return `cheat settimeofday ${clean}`;
}

export function buildHordeCommand(
  mode: 'CRATE' | 'ELEMENT',
  difficulty: number
): string {
  const clamped = Math.max(1, Math.min(4, Math.round(difficulty)));
  return `cheat StartNearestHorde ${mode} ${clamped}`;
}
