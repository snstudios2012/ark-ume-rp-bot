import { describe, expect, it } from 'vitest';
import { isServerAdmin } from '../src/discord/permissions';
import { createMockD1 } from './helpers/mock-d1';

describe('isServerAdmin', () => {
  it('returns true for ADMINISTRATOR bitfield (0x8)', async () => {
    const db = createMockD1();
    const result = await isServerAdmin(
      {
        guild_id: 'guild-1',
        member: { permissions: '8', roles: [] },
      },
      db
    );
    expect(result).toBe(true);
  });

  it('returns false for regular members without ADMINISTRATOR or RP Admin role', async () => {
    const db = createMockD1();
    const result = await isServerAdmin(
      {
        guild_id: 'guild-1',
        member: { permissions: '0', roles: ['role-123'] },
      },
      db
    );
    expect(result).toBe(false);
  });

  it('returns true when rp_admin_role_id matches member.roles', async () => {
    const db = createMockD1();
    await db
      .prepare(
        `INSERT INTO guild_settings (guild_id, rp_admin_role_id) VALUES (?1, ?2)`
      )
      .bind('guild-1', 'rp-admin-999')
      .run();

    const result = await isServerAdmin(
      {
        guild_id: 'guild-1',
        member: { permissions: '0', roles: ['rp-admin-999'] },
      },
      db
    );
    expect(result).toBe(true);
  });
});
