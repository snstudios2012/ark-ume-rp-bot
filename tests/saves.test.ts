import { describe, expect, it } from 'vitest';
import {
  createSave,
  deleteSave,
  getSaves,
  renameSave,
  switchActiveSave,
} from '../src/db/saves';
import { createMockD1 } from './helpers/mock-d1';

describe('saves backend', () => {
  it('isolates save slots between two players and two guilds', async () => {
    const db = createMockD1();

    await createSave(db, 'guild-1', 'user-1', 1, 'Alpha');
    await createSave(db, 'guild-1', 'user-2', 1, 'Beta');
    await createSave(db, 'guild-2', 'user-1', 1, 'Gamma');

    const g1u1 = await getSaves(db, 'guild-1', 'user-1');
    const g1u2 = await getSaves(db, 'guild-1', 'user-2');
    const g2u1 = await getSaves(db, 'guild-2', 'user-1');

    expect(g1u1).toHaveLength(1);
    expect(g1u1[0].name).toBe('Alpha');
    expect(g1u2).toHaveLength(1);
    expect(g1u2[0].name).toBe('Beta');
    expect(g2u1).toHaveLength(1);
    expect(g2u1[0].name).toBe('Gamma');
  });

  it('enforces max 3-slot limit per player per guild', async () => {
    const db = createMockD1();

    await createSave(db, 'guild-1', 'user-1', 1, 'One');
    await createSave(db, 'guild-1', 'user-1', 2, 'Two');
    await createSave(db, 'guild-1', 'user-1', 3, 'Three');

    await expect(
      createSave(db, 'guild-1', 'user-1', 4, 'Four')
    ).rejects.toThrow();
  });

  it('switches, renames, and deletes active vs inactive saves', async () => {
    const db = createMockD1();

    const s1 = await createSave(db, 'guild-1', 'user-1', 1, 'First');
    const s2 = await createSave(db, 'guild-1', 'user-1', 2, 'Second');

    expect(s1.is_active).toBe(1);
    expect(s2.is_active).toBe(0);

    await switchActiveSave(db, 'guild-1', 'user-1', s2.save_id);
    let saves = await getSaves(db, 'guild-1', 'user-1');
    expect(saves.find((s) => s.save_id === s2.save_id)?.is_active).toBe(1);
    expect(saves.find((s) => s.save_id === s1.save_id)?.is_active).toBe(0);

    await renameSave(db, 'guild-1', 'user-1', s2.save_id, '  New   Name  ');
    saves = await getSaves(db, 'guild-1', 'user-1');
    expect(saves.find((s) => s.save_id === s2.save_id)?.name).toBe('New Name');

    // Deleting active save (s2) should promote remaining save (s1) to active
    await deleteSave(db, 'guild-1', 'user-1', s2.save_id);
    saves = await getSaves(db, 'guild-1', 'user-1');
    expect(saves).toHaveLength(1);
    expect(saves[0].save_id).toBe(s1.save_id);
    expect(saves[0].is_active).toBe(1);
  });
});
