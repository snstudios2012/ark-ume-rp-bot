import starterKitData from '../../docs/raw/starterKit.json';
import { calculateMaxWildLevel, calculateQuality } from './quality';

export interface StarterKitEntry {
  id: string;
  name: string;
  category: string;
  spawn_blueprint: string;
  needs_math: string;
  restricted: string;
}

export const MAX_STARTER_REROLLS = 3;
const RESTRICTED_MAPS = new Set(['map_aberration', 'map_genesis1']);

const entries = starterKitData as StarterKitEntry[];

export function getStarterMaps(): StarterKitEntry[] {
  return entries.filter((e) => e.category === 'map_choice');
}

export function getStarterMapById(mapId: string): StarterKitEntry | undefined {
  return getStarterMaps().find((m) => m.id === mapId);
}

export function getEligibleStarterTames(mapId: string): StarterKitEntry[] {
  const isRestrictedMap = RESTRICTED_MAPS.has(mapId);
  return entries.filter(
    (e) =>
      e.category === 'tame' &&
      (!isRestrictedMap || e.restricted !== 'yes')
  );
}

export function getStarterTameById(tameId: string): StarterKitEntry | undefined {
  return entries.find((e) => e.category === 'tame' && e.id === tameId);
}

export function rollStarterTame(
  mapId: string,
  excludeTameId?: string | null,
  rng: () => number = Math.random
): StarterKitEntry {
  const pool = getEligibleStarterTames(mapId);
  const filtered =
    excludeTameId && pool.length > 1
      ? pool.filter((t) => t.id !== excludeTameId)
      : pool;
  const idx = Math.floor(rng() * filtered.length);
  return filtered[idx] ?? pool[0];
}

export function formatStarterTameCode(
  tame: StarterKitEntry,
  difficultyValue: number
): string {
  const level = calculateMaxWildLevel(difficultyValue);
  return `${tame.spawn_blueprint} ${level}`;
}

export function getStarterGearCodes(difficultyValue: number): Array<{
  id: string;
  name: string;
  code: string;
}> {
  const quality = calculateQuality(difficultyValue);
  const gearCategories = new Set(['armor_set', 'tool', 'weapon', 'ammo']);
  return entries
    .filter((e) => gearCategories.has(e.category))
    .map((e) => {
      if (e.category === 'armor_set') {
        return {
          id: e.id,
          name: e.name,
          code: `${e.spawn_blueprint} ${quality} 0`,
        };
      }
      if (e.category === 'ammo') {
        return {
          id: e.id,
          name: `${e.name} (x100)`,
          code: `cheat gfi ${e.spawn_blueprint} 100 ${quality} 0`,
        };
      }
      const q = e.needs_math === 'quality' ? quality : 0;
      return {
        id: e.id,
        name: e.name,
        code: `cheat gfi ${e.spawn_blueprint} 1 ${q} 0`,
      };
    });
}

export function getStitchedStarterKitCode(
  difficultyValue: number,
  tame?: StarterKitEntry | null
): string {
  const codes = getStarterGearCodes(difficultyValue).map((g) => g.code);
  if (tame) {
    codes.push(formatStarterTameCode(tame, difficultyValue));
  }
  return codes.join(' | ');
}
