import shopData from '../../docs/raw/shop.json';

interface RawShopItem {
  id: string;
  name: string;
  currency: string;
  cost: number;
  rewardItem: string;
  category: string;
}

export type ShopCurrency = 'evo_coins' | 'primal_essence';

export interface ShopItem {
  id: string;
  name: string;
  currency: ShopCurrency;
  cost: number;
  rewardItem: string;
  category: string;
}

const LOCKED_PRICE_OVERRIDES: Record<string, number> = {
  'Chibi License Draw Card': 300,
  'Chibi License Selector Card': 600,
};

function normalizeCurrency(raw: string): ShopCurrency {
  const lower = raw.toLowerCase();
  if (lower.includes('primal')) return 'primal_essence';
  return 'evo_coins';
}

const items: ShopItem[] = (shopData as RawShopItem[]).map((item) => ({
  id: item.id,
  name: item.name,
  currency: normalizeCurrency(item.currency),
  cost: LOCKED_PRICE_OVERRIDES[item.name] ?? item.cost,
  rewardItem: item.rewardItem,
  category: item.category,
}));

export function getShopItemsByCurrency(currency: ShopCurrency): ShopItem[] {
  return items.filter((i) => i.currency === currency);
}

export function getShopItemById(itemId: string): ShopItem | undefined {
  return items.find((i) => i.id === itemId);
}

export function getDiscountedCost(baseCost: number, discountPct: number): number {
  const clamped = Math.max(0, Math.min(90, discountPct));
  return Math.max(1, Math.round(baseCost * (1 - clamped / 100)));
}
