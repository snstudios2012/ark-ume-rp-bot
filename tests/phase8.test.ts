import { describe, expect, it } from 'vitest';
import {
  getGuildAdminRoleIds,
  setGuildAdminRoles,
} from '../src/db/guild-settings';
import {
  getPlayerPublicProfile,
  getServerLeaderboard,
} from '../src/db/leaderboard';
import { createSave, getSaves } from '../src/db/saves';
import {
  acceptDirectTrade,
  closeTradeListing,
  createDirectTrade,
  createTradeListing,
  getOpenListings,
} from '../src/db/trade-hub';
import { isServerAdmin } from '../src/discord/permissions';
import { calculateRechargedRerollsUsed } from '../src/game/rerolls';
import {
  buildCrateCommand,
  buildHordeCommand,
  buildLevelUpAoeCommand,
  buildLevelUpCommand,
  buildTimeCommand,
} from '../src/game/special-cards';
import { createMockD1 } from './helpers/mock-d1';

describe('multiple RP admin roles', () => {
  it('supports multiple roles per server and grants isServerAdmin', async () => {
    const db = createMockD1();
    await setGuildAdminRoles(db, 'guild-1', ['role-a', 'role-b']);
    expect(await getGuildAdminRoleIds(db, 'guild-1')).toEqual([
      'role-a',
      'role-b',
    ]);

    expect(
      await isServerAdmin(
        { guild_id: 'guild-1', member: { permissions: '0', roles: ['role-b'] } },
        db
      )
    ).toBe(true);
    expect(
      await isServerAdmin(
        { guild_id: 'guild-1', member: { permissions: '0', roles: ['role-c'] } },
        db
      )
    ).toBe(false);
  });
});

describe('legendary chibi reroll recharge', () => {
  it('recharges 1 reroll every 3 days without going below 0 used', () => {
    const last = '2026-12-20T00:00:00.000Z';
    const after4Days = new Date('2026-12-24T00:00:00.000Z');
    const after10Days = new Date('2026-12-30T00:00:00.000Z');

    const r1 = calculateRechargedRerollsUsed(3, 2, last, after4Days);
    expect(r1.recharged).toBe(1);
    expect(r1.nextUsed).toBe(1);

    const r2 = calculateRechargedRerollsUsed(3, 2, last, after10Days);
    expect(r2.recharged).toBe(2);
    expect(r2.nextUsed).toBe(0);
  });
});

describe('per-server leaderboard and profile inspect', () => {
  it('ranks active saves by evo_coins and returns read-only profile', async () => {
    const db = createMockD1();
    const s1 = await createSave(db, 'guild-1', 'u1', 1, 'Alice');
    const s2 = await createSave(db, 'guild-1', 'u2', 1, 'Bob');
    await db
      .prepare(`UPDATE saves SET evo_coins = 500 WHERE save_id = ?1`)
      .bind(s1.save_id)
      .run();
    await db
      .prepare(`UPDATE saves SET evo_coins = 1200 WHERE save_id = ?1`)
      .bind(s2.save_id)
      .run();

    const rows = await getServerLeaderboard(db, 'guild-1', 'evo_coins', 10);
    expect(rows).toHaveLength(2);
    expect(rows[0].user_id).toBe('u2');

    const profile = await getPlayerPublicProfile(db, 'guild-1', 'u1');
    expect(profile?.evo_coins).toBe(500);
  });
});

describe('trade hub listings and direct trades', () => {
  it('creates/closes listings and executes direct coin trades', async () => {
    const db = createMockD1();
    const s1 = await createSave(db, 'guild-1', 'u1', 1, 'Alice');
    const s2 = await createSave(db, 'guild-1', 'u2', 1, 'Bob');
    await db
      .prepare(`UPDATE saves SET evo_coins = 300 WHERE save_id = ?1`)
      .bind(s1.save_id)
      .run();

    const listing = await createTradeListing(
      db,
      'guild-1',
      'u1',
      s1.save_id,
      'for_sale',
      'Recolor Card',
      150
    );
    expect(await getOpenListings(db, 'guild-1', 'for_sale')).toHaveLength(1);
    expect(await closeTradeListing(db, 'guild-1', 'u1', listing.listing_id)).toBe(true);

    const trade = await createDirectTrade(
      db,
      'guild-1',
      'u1',
      s1.save_id,
      'u2',
      100,
      0
    );
    const res = await acceptDirectTrade(
      db,
      'guild-1',
      trade.trade_id,
      'u2',
      s2.save_id
    );
    expect(res.ok).toBe(true);

    const [a] = await getSaves(db, 'guild-1', 'u1');
    const [b] = await getSaves(db, 'guild-1', 'u2');
    expect(a.evo_coins).toBe(200);
    expect(b.evo_coins).toBe(100);
  });
});

describe('special card command builders', () => {
  it('builds valid commands for Crate, Level UP, AOE, Time, and Horde', () => {
    expect(buildCrateCommand(5)).toBe('cheat StartSpaceCrate 5');
    expect(buildLevelUpCommand('health', 10)).toContain('levelup health 10');
    expect(buildLevelUpAoeCommand('melee', 1200, 5)).toBe(
      'cheat levelupaoe melee 1000 5'
    );
    expect(buildTimeCommand('12:30:00')).toBe('cheat settimeofday 12:30:00');
    expect(buildHordeCommand('ELEMENT', 3)).toBe(
      'cheat StartNearestHorde ELEMENT 3'
    );
  });
});
