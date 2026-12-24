import chibiDbData from '../../docs/raw/chibiDB.json';
import tameDbData from '../../docs/raw/tameDB.json';
import type { TameEntry } from './starter-draft';

interface RawChibiEntry {
  chibi_name: string;
  category: string;
  type: string;
  rarity: string;
  gficommand: string;
}

export interface ChibiEntry {
  id: string;
  name: string;
  rarity: string;
  gficommand: string;
}

function slugifyChibiName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const tames = tameDbData as TameEntry[];
const chibis: ChibiEntry[] = (chibiDbData as RawChibiEntry[]).map((c) => ({
  id: slugifyChibiName(c.chibi_name),
  name: c.chibi_name,
  rarity: c.rarity,
  gficommand: c.gficommand,
}));

const chibiMap = new Map<string, ChibiEntry>(chibis.map((c) => [c.id, c]));

export function getChibiById(id: string): ChibiEntry | undefined {
  return chibiMap.get(id);
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getGlobalFeaturedTame(dateKey: string): TameEntry {
  const idx = hashDateKey(`tame:${dateKey}`) % tames.length;
  return tames[idx];
}

export function getGlobalFeaturedChibi(dateKey: string): ChibiEntry {
  const idx = hashDateKey(`chibi:${dateKey}`) % chibis.length;
  return chibis[idx];
}

function pickUniqueRandom<T extends { id: string }>(
  pool: T[],
  count: number,
  excludeIds: Set<string>,
  rng: () => number
): T[] {
  const available = pool.filter((item) => !excludeIds.has(item.id));
  const picked: T[] = [];
  const target = Math.min(count, available.length);

  while (picked.length < target && available.length > 0) {
    const idx = Math.floor(rng() * available.length);
    const [item] = available.splice(idx, 1);
    if (item) {
      picked.push(item);
    }
  }
  return picked;
}

/**
 * Daily License Draft Roll from FINAL_RULESHEET.md §6:
 * 5 Tames and 5 Chibis (4 unique to player + 1 global featured Tame/Chibi).
 */
export function rollDailyDraftOptions(
  dateKey: string,
  rng: () => number = Math.random
): { tameOptions: TameEntry[]; chibiOptions: ChibiEntry[] } {
  const featuredTame = getGlobalFeaturedTame(dateKey);
  const featuredChibi = getGlobalFeaturedChibi(dateKey);

  const uniqueTames = pickUniqueRandom(
    tames,
    4,
    new Set([featuredTame.id]),
    rng
  );
  const uniqueChibis = pickUniqueRandom(
    chibis,
    4,
    new Set([featuredChibi.id]),
    rng
  );

  return {
    tameOptions: [...uniqueTames, featuredTame],
    chibiOptions: [...uniqueChibis, featuredChibi],
  };
}
