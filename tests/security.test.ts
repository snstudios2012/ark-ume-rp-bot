import { describe, expect, it, vi } from 'vitest';
import type { SaveSlot } from '../src/db/saves';
import { isAdminCustomId, isPanelOwner } from '../src/discord/permissions';
import * as verifyModule from '../src/discord/verify';
import worker from '../src/index';
import { buildDashboardResponse } from '../src/ui/dashboard';
import {
  EPHEMERAL_COMPONENTS_V2,
  EPHEMERAL_FLAG,
  IS_COMPONENTS_V2,
} from '../src/ui/flags';
import { buildAdminPlaceholderResponse } from '../src/ui/saves';
import { createMockD1 } from './helpers/mock-d1';

const sampleSave: SaveSlot = {
  save_id: 'save-1',
  guild_id: 'guild-1',
  user_id: 'owner-1',
  slot_number: 1,
  name: 'Survivor',
  is_active: 1,
  evo_coins: 100,
  primal_essence: 50,
  streak: 3,
  max_streak: 7,
  last_daily_roll_date: null,
  streak_shields_used: 0,
  free_rerolls_used: 0,
  last_reroll_recharge_at: null,
  last_daily_pursuit_date: null,
  death_count: 0,
  difficulty_value: 5,
  starter_kit_state: 'completed',
  starter_kit_map_id: 'map_island',
  starter_kit_rerolls_used: 0,
  starter_kit_tame_id: 'tame_stego',
  starter_draft_completed: 1,
  created_at: '2026-12-24T00:00:00Z',
  updated_at: '2026-12-24T00:00:00Z',
};

describe('panel visibility flags', () => {
  it('combines Components V2 (32768) and Ephemeral (64) into 32832', () => {
    expect(IS_COMPONENTS_V2).toBe(32768);
    expect(EPHEMERAL_FLAG).toBe(64);
    expect(EPHEMERAL_COMPONENTS_V2).toBe(32832);
  });

  it('marks /ark dashboard and Admin responses as ephemeral Components V2', () => {
    const dashboard = buildDashboardResponse(sampleSave, 'Player', true, 4);
    expect(dashboard.data.flags).toBe(32832);

    const dashboardUpdate = buildDashboardResponse(sampleSave, 'Player', true, 7);
    expect(dashboardUpdate.data.flags).toBe(32832);

    const adminPanel = buildAdminPlaceholderResponse();
    expect(adminPanel.data.flags).toBe(32832);
  });
});

describe('panel ownership and admin guards', () => {
  it('identifies admin custom IDs correctly', () => {
    expect(isAdminCustomId('nav:admin')).toBe(true);
    expect(isAdminCustomId('admin:set_role')).toBe(true);
    expect(isAdminCustomId('nav:saves')).toBe(false);
  });

  it('allows owner and blocks different user clicking another panel', () => {
    const interaction = {
      message: {
        interaction_metadata: {
          user: { id: 'owner-1' },
        },
      },
    };
    expect(isPanelOwner(interaction, 'owner-1')).toBe(true);
    expect(isPanelOwner(interaction, 'intruder-2')).toBe(false);
  });

  it('blocks non-admin from admin: component interaction with ephemeral error', async () => {
    vi.spyOn(verifyModule, 'verifyDiscordSignature').mockResolvedValue(true);
    const db = createMockD1();
    const request = new Request('https://example.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 3,
        guild_id: 'guild-1',
        data: { custom_id: 'admin:set_role' },
        member: {
          permissions: '0',
          roles: [],
          user: { id: 'user-1', username: 'Regular' },
        },
        message: {
          interaction_metadata: { user: { id: 'user-1' } },
        },
      }),
    });

    const response = await worker.fetch(request, {
      DB: db,
      DISCORD_PUBLIC_KEY: 'dummy',
    });
    const body = (await response.json()) as {
      type: number;
      data: { flags: number; content: string };
    };

    expect(body.type).toBe(4);
    expect(body.data.flags).toBe(64);
    expect(body.data.content).toContain('do not have server admin permission');
  });

  it('blocks another user from clicking someone else panel button', async () => {
    vi.spyOn(verifyModule, 'verifyDiscordSignature').mockResolvedValue(true);
    const db = createMockD1();
    const request = new Request('https://example.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 3,
        guild_id: 'guild-1',
        data: { custom_id: 'nav:saves' },
        member: {
          permissions: '0',
          roles: [],
          user: { id: 'intruder-2', username: 'Other' },
        },
        message: {
          interaction_metadata: { user: { id: 'owner-1' } },
        },
      }),
    });

    const response = await worker.fetch(request, {
      DB: db,
      DISCORD_PUBLIC_KEY: 'dummy',
    });
    const body = (await response.json()) as {
      type: number;
      data: { flags: number; content: string };
    };

    expect(body.type).toBe(4);
    expect(body.data.flags).toBe(64);
    expect(body.data.content).toContain('/ark');
  });
});
