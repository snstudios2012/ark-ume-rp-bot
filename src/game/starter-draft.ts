import tameDbData from '../../docs/raw/tameDB.json';

export interface TameEntry {
  id: string;
  name: string;
  gameStage: string;
  category: string;
  type: string;
  rarity: number;
  role: string;
}

const tames = tameDbData as TameEntry[];
const tameMap = new Map<string, TameEntry>(tames.map((t) => [t.id, t]));

export function getTameById(id: string): TameEntry | undefined {
  return tameMap.get(id);
}

function getStageWeight(gameStage: string): number {
  const normalized = gameStage.toLowerCase();
  if (normalized.includes('early')) return 3;
  if (normalized.includes('mid')) return 2;
  return 1;
}

/**
 * Rolls `count` unique tames weighted by gameStage: Early (3) > Midgame (2) > Endgame (1).
 */
export function rollStarterDraftOptions(
  count = 25,
  rng: () => number = Math.random
): TameEntry[] {
  const available = [...tames];
  const chosen: TameEntry[] = [];
  const target = Math.min(count, available.length);

  while (chosen.length < target && available.length > 0) {
    const totalWeight = available.reduce(
      (sum, t) => sum + getStageWeight(t.gameStage),
      0
    );
    let roll = rng() * totalWeight;
    let pickedIndex = 0;

    for (let i = 0; i < available.length; i++) {
      roll -= getStageWeight(available[i].gameStage);
      if (roll <= 0) {
        pickedIndex = i;
        break;
      }
    }

    const [picked] = available.splice(pickedIndex, 1);
    if (picked) {
      chosen.push(picked);
    }
  }

  return chosen;
}
