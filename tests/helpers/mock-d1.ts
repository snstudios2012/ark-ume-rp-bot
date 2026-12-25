import { DatabaseSync } from 'node:sqlite';

export function createMockD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE guild_settings (
      guild_id TEXT PRIMARY KEY,
      rp_admin_role_id TEXT NULL,
      daily_reset_hour_utc INTEGER NOT NULL DEFAULT 0,
      daily_reset_minute_utc INTEGER NOT NULL DEFAULT 0,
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
      max_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_roll_date TEXT NULL,
      streak_shields_used INTEGER NOT NULL DEFAULT 0,
      free_rerolls_used INTEGER NOT NULL DEFAULT 0,
      last_daily_pursuit_date TEXT NULL,
      death_count INTEGER NOT NULL DEFAULT 0,
      difficulty_value REAL NULL,
      starter_kit_state TEXT NOT NULL DEFAULT 'pending',
      starter_kit_map_id TEXT NULL,
      starter_kit_rerolls_used INTEGER NOT NULL DEFAULT 0,
      starter_kit_tame_id TEXT NULL,
      starter_draft_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (guild_id, user_id, slot_number)
    );
    CREATE TABLE licenses (
      save_id TEXT NOT NULL,
      license_type TEXT NOT NULL CHECK (license_type IN ('tame', 'chibi')),
      item_id TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (save_id, license_type, item_id)
    );
    CREATE TABLE starter_draft_rolls (
      save_id TEXT PRIMARY KEY,
      option_ids_json TEXT NOT NULL,
      picked_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE daily_draft_rolls (
      save_id TEXT PRIMARY KEY,
      roll_date TEXT NOT NULL,
      tame_option_ids_json TEXT NOT NULL,
      chibi_option_ids_json TEXT NOT NULL,
      tame_picked_ids_json TEXT NOT NULL DEFAULT '[]',
      chibi_picked_ids_json TEXT NOT NULL DEFAULT '[]',
      completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE code_vault (
      vault_id TEXT PRIMARY KEY,
      save_id TEXT NOT NULL,
      label TEXT NOT NULL,
      code TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );
    CREATE TABLE pursuit_completions (
      save_id TEXT NOT NULL,
      pursuit_key TEXT NOT NULL,
      pursuit_type TEXT NOT NULL CHECK (pursuit_type IN ('daily', 'weekly', 'regular')),
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (save_id, pursuit_key)
    );
    CREATE TABLE inventory_cards (
      save_id TEXT NOT NULL,
      card_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (save_id, card_name)
    );
    CREATE TABLE zoologist_tames (
      save_id TEXT NOT NULL,
      creature_name TEXT NOT NULL,
      tamed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (save_id, creature_name)
    );
    CREATE TABLE guild_admin_roles (
      guild_id TEXT NOT NULL,
      role_id TEXT NOT NULL,
      added_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (guild_id, role_id)
    );
    CREATE TABLE trade_listings (
      listing_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      seller_user_id TEXT NOT NULL,
      seller_save_id TEXT NOT NULL,
      listing_type TEXT NOT NULL CHECK (listing_type IN ('for_sale', 'looking_for')),
      item_summary TEXT NOT NULL,
      price_coins INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE direct_trades (
      trade_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      from_user_id TEXT NOT NULL,
      from_save_id TEXT NOT NULL,
      to_user_id TEXT NOT NULL,
      offer_coins INTEGER NOT NULL DEFAULT 0,
      offer_card_name TEXT NULL,
      request_coins INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
