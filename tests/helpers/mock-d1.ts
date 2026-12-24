import { DatabaseSync } from 'node:sqlite';

export function createMockD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE guild_settings (
      guild_id TEXT PRIMARY KEY,
      rp_admin_role_id TEXT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE saves (
      save_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      slot_number INTEGER NOT NULL CHECK (slot_number BETWEEN 1 AND 3),
      name TEXT NOT NULL DEFAULT 'Survivor',
      is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
      evo_coins INTEGER NOT NULL DEFAULT 0,
      primal_essence INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (guild_id, user_id, slot_number)
    );
  `);

  function makeStatement(sql: string, params: unknown[] = []) {
    return {
      bind(...args: unknown[]) {
        return makeStatement(sql, args);
      },
      async first<T = unknown>(): Promise<T | null> {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...(params as never[])) as T | undefined;
        return row ?? null;
      },
      async all<T = unknown>() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...(params as never[])) as T[];
        return { results, success: true, meta: { changes: 0 } };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...(params as never[]));
        return { success: true, meta: { changes: Number(info.changes) } };
      },
    };
  }

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    async batch(statements: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    },
  } as unknown as D1Database;
}
