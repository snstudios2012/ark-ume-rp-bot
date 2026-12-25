import { describe, expect, it } from 'vitest';
import type { SaveSlot } from '../src/db/saves';
import { getPoolOptionsForCategory } from '../src/game/cards';
import { getShopItemsByCurrency } from '../src/game/shop';
import { buildSelectorPageResponse } from '../src/ui/cards';
import { buildDashboardResponse } from '../src/ui/dashboard';
import { buildInventoryResponse } from '../src/ui/inventory';
import { buildLeaderboardResponse } from '../src/ui/leaderboard';
import { buildAdminPlaceholderResponse, buildSavesResponse } from '../src/ui/saves';
import { buildSettingsResponse } from '../src/ui/settings';
import { buildShopResponse } from '../src/ui/shop';

const sampleSave: SaveSlot = {
  save_id: 'save-1',
  guild_id: 'guild-1',
  user_id: 'user-1',
  slot_number: 1,
  name: 'Survivor',
  is_active: 1,
  evo_coins: 500,
  primal_essence: 100,
  streak: 5,
  max_streak: 10,
  last_daily_roll_date: null,
  streak_shields_used: 0,
  free_rerolls_used: 0,
  last_reroll_recharge_at: null,
  last_daily_pursuit_date: null,
  death_count: 2,
  difficulty_value: 5,
  starter_kit_state: 'pending',
  starter_kit_map_id: null,
  starter_kit_rerolls_used: 0,
  starter_kit_tame_id: null,
  starter_draft_completed: 0,
  created_at: '2026-12-25T00:00:00Z',
  updated_at: '2026-12-25T00:00:00Z',
};

function assertValidDiscordMessage(payload: unknown, label: string) {
  const seen = new Set<string>();

  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.type === 1 && Array.isArray(obj.components)) {
      expect(
        obj.components.length,
        `${label}: ActionRow has ${obj.components.length} components (max 5)`
      ).toBeLessThanOrEqual(5);
    }
    if (typeof obj.custom_id === 'string') {
      expect(
        obj.custom_id.length,
        `${label}: custom_id "${obj.custom_id}" exceeds 100 chars`
      ).toBeLessThanOrEqual(100);
      expect(
        seen.has(obj.custom_id),
        `${label}: duplicate custom_id "${obj.custom_id}"`
      ).toBe(false);
      seen.add(obj.custom_id);
    }
    for (const val of Object.values(obj)) {
      walk(val);
    }
  }

  walk(payload);
}

describe('Discord UI validator', () => {
  it('validates Dashboard, Settings, Saves, Admin, Shop, Inventory, Selector, and Leaderboard', () => {
    assertValidDiscordMessage(buildDashboardResponse(sampleSave, 'Player', true, 4), 'dashboard');
    assertValidDiscordMessage(buildSettingsResponse(sampleSave, true), 'settings');
    assertValidDiscordMessage(buildSavesResponse([sampleSave]), 'saves');
    assertValidDiscordMessage(buildAdminPlaceholderResponse(0, 0), 'admin');

    const evoItems = getShopItemsByCurrency('evo_coins');
    assertValidDiscordMessage(
      buildShopResponse({ save: sampleSave, items: evoItems, currency: 'evo_coins', discountPct: 0, page: 0 }),
      'shop-page-0'
    );
    assertValidDiscordMessage(
      buildShopResponse({ save: sampleSave, items: evoItems, currency: 'evo_coins', discountPct: 0, page: 1 }),
      'shop-page-1'
    );

    const cards = Array.from({ length: 25 }, (_, i) => ({
      card_name: `Card ${i + 1}`,
      quantity: i + 1,
    }));
    assertValidDiscordMessage(
      buildInventoryResponse({ save: sampleSave, tab: 'cards', cards, tameIds: [], chibiIds: [], page: 0 }),
      'inv-cards-page-0'
    );
    assertValidDiscordMessage(
      buildInventoryResponse({ save: sampleSave, tab: 'cards', cards, tameIds: [], chibiIds: [], page: 1 }),
      'inv-cards-page-1'
    );

    const bpPool = getPoolOptionsForCategory('Blueprint', 3.22);
    assertValidDiscordMessage(
      buildSelectorPageResponse({ cardName: 'Blueprint Selector Card', cardIndex: 0, pool: bpPool, page: 1 }),
      'selector-page-1'
    );

    assertValidDiscordMessage(
      buildLeaderboardResponse('evo_coins', []),
      'leaderboard-empty'
    );
  });
});
