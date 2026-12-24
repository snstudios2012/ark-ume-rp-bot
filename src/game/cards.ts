import cardDbData from '../../docs/raw/cardDB.json';
import chibiDbData from '../../docs/raw/chibiDB.json';
import colorDbData from '../../docs/raw/colorDB.json';
import rewardsLibraryData from '../../docs/raw/rewardsLibrary.json';
import tameDbData from '../../docs/raw/tameDB.json';
import { getChibiShatterEssence, getTameShatterEssence } from './shatter';

export interface CardEntry {
  card_name: string;
  card_type: string; // 'Normal' | 'Draw' | 'Selector'
  reward_category: string;
  requires_quality: string; // 'YES' | 'NO'
  requires_user_input: string; // 'YES' | 'NO'
}

export interface RewardItemEntry {
  item_name: string;
  reward_category: string;
  type: string;
  gfi_path: string;
  base_qty: number;
  requires_quality: number | boolean | string;
}

interface RawColorEntry {
  id?: number | string;
  color_id?: number | string;
  name?: string;
  color_name?: string;
}

interface RawTameEntry {
  id: string;
  name: string;
  rarity: number;
}

interface RawChibiEntry {
  chibi_name: string;
  rarity: string;
  gficommand: string;
}

export interface PoolOption {
  id: string;
  label: string;
  description: string;
  kind: 'reward' | 'tame' | 'chibi' | 'color';
  subCategory?: string;
  code?: string;
  shatterEssence?: number;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const cards = cardDbData as CardEntry[];
const rewards = rewardsLibraryData as RewardItemEntry[];
const colors = colorDbData as RawColorEntry[];
const tames = tameDbData as RawTameEntry[];
const chibis = chibiDbData as RawChibiEntry[];

const cardMap = new Map<string, CardEntry>(
  cards.map((c) => [c.card_name.toLowerCase(), c])
);

export function getCardByName(cardName: string): CardEntry | undefined {
  return cardMap.get(cardName.trim().toLowerCase());
}

export function getAllCards(): CardEntry[] {
  return cards;
}

export function stitchRewardCode(
  item: RewardItemEntry,
  quality: number,
  isBlueprint: boolean
): string {
  const path = item.gfi_path.trim();
  const lower = path.toLowerCase();
  if (lower.startsWith('cheat') || lower.startsWith('summon')) {
    return path;
  }
  const needsQ =
    item.requires_quality === 1 ||
    item.requires_quality === true ||
    String(item.requires_quality).toUpperCase() === 'YES';
  const qVal = needsQ ? quality : 0;
  const bpFlag = isBlueprint ? 1 : 0;
  const qty = item.base_qty || 1;
  return `cheat gfi ${path} ${qty} ${qVal} ${bpFlag}`;
}

function getAlphaBucket(label: string): string {
  const ch = label.trim().charAt(0).toUpperCase();
  if (ch >= 'A' && ch <= 'F') return 'A–F';
  if (ch >= 'G' && ch <= 'M') return 'G–M';
  if (ch >= 'N' && ch <= 'S') return 'N–S';
  return 'T–Z';
}

export function getSubCategories(pool: PoolOption[]): string[] {
  const seen = new Set<string>();
  for (const item of pool) {
    if (item.subCategory) seen.add(item.subCategory);
  }
  return [...seen];
}

export function getPoolOptionsForCategory(
  rewardCategory: string,
  quality: number
): PoolOption[] {
  const cat = rewardCategory.trim();

  if (cat === 'Tames') {
    return tames.map((t) => ({
      id: t.id,
      label: t.name,
      description: `Tame License • Rarity ${t.rarity}`,
      kind: 'tame' as const,
      subCategory: (t as { gameStage?: string }).gameStage ?? 'Other',
      shatterEssence: getTameShatterEssence(t.rarity),
    }));
  }

  if (cat === 'Chibi') {
    return chibis.map((c) => ({
      id: slugify(c.chibi_name),
      label: c.chibi_name,
      description: `Chibi License • ${c.rarity}`,
      kind: 'chibi' as const,
      subCategory: c.rarity,
      code: c.gficommand,
      shatterEssence: getChibiShatterEssence(c.rarity),
    }));
  }

  if (cat === 'Recolor') {
    return colors.map((col, idx) => {
      const colorId = String(col.color_id ?? col.id ?? idx);
      const colorName = String(col.color_name ?? col.name ?? `Color ${colorId}`);
      return {
        id: colorId,
        label: `${colorName} (ID ${colorId})`,
        description: 'Recolor dino region command',
        kind: 'color' as const,
        subCategory: getAlphaBucket(colorName),
        code: `cheat setTargetDinoColor 0 ${colorId}`,
      };
    });
  }

  if (cat === 'Saddle') {
    return rewards
      .filter((r) => r.reward_category === 'Blueprint/Saddle')
      .map((r, idx) => ({
        id: `${idx}`,
        label: r.item_name,
        description: r.type || 'Saddle',
        kind: 'reward' as const,
        subCategory: getAlphaBucket(r.item_name),
        code: stitchRewardCode(r, quality, false),
      }));
  }

  if (cat === 'Blueprint') {
    return rewards
      .filter(
        (r) =>
          r.reward_category === 'Blueprint' ||
          r.reward_category === 'Blueprint/Saddle'
      )
      .map((r, idx) => ({
        id: `${idx}`,
        label: r.item_name,
        description: r.type || 'Blueprint',
        kind: 'reward' as const,
        subCategory: r.type || 'Other',
        code: stitchRewardCode(r, quality, true),
      }));
  }

  return rewards
    .filter((r) => r.reward_category === cat)
    .map((r, idx) => ({
      id: `${idx}`,
      label: r.item_name,
      description: r.type || cat,
      kind: 'reward' as const,
      subCategory: cat === 'Skin' ? getAlphaBucket(r.item_name) : r.type || undefined,
      code: stitchRewardCode(r, quality, false),
    }));
}

export function redeemNormalCard(
  card: CardEntry,
  quality: number
): { label: string; code: string } {
  const pool = getPoolOptionsForCategory(card.reward_category, quality);
  const codes = pool
    .map((o) => o.code)
    .filter((c): c is string => Boolean(c));
  return {
    label: card.card_name,
    code: codes.join(' | '),
  };
}

export function drawFromPool(
  pool: PoolOption[],
  rng: () => number = Math.random
): PoolOption | null {
  if (pool.length === 0) return null;
  const idx = Math.floor(rng() * pool.length);
  return pool[idx] ?? pool[0];
}
