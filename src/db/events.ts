import { nowEpoch } from '../config';
import type { ActiveEvent, DiscountTarget, EventScope, StackMode } from '../services/pricing';

export interface EventRow {
  id: string;
  guild_id: string;
  shop_id: string;
  name: string;
  discount_percent: number;
  discount_target: DiscountTarget;
  stack_mode: StackMode;
  scope: EventScope;
  target_ids_json: string;
  starts_at: number | null;
  ends_at: number | null;
  is_active: number;
  created_by_id: string;
  created_at: number;
  updated_at: number;
}

export function mapEventRow(row: EventRow): ActiveEvent {
  let targetIds: string[] = [];
  try {
    const parsed = JSON.parse(row.target_ids_json);
    if (Array.isArray(parsed)) {
      targetIds = parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    targetIds = [];
  }
  return {
    id: row.id,
    name: row.name,
    discountPercent: row.discount_percent,
    discountTarget: row.discount_target,
    stackMode: row.stack_mode,
    scope: row.scope,
    targetIds,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isActive: row.is_active === 1,
  };
}

export async function listShopEvents(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<EventRow[]> {
  const res = await db
    .prepare(
      'SELECT * FROM events WHERE guild_id = ? AND shop_id = ? ORDER BY is_active DESC, created_at DESC',
    )
    .bind(guildId, shopId)
    .all<EventRow>();
  return res.results;
}

export async function createEvent(
  db: D1Database,
  input: Omit<EventRow, 'created_at' | 'updated_at'>,
): Promise<void> {
  const now = nowEpoch();
  await db
    .prepare(
      `INSERT INTO events (
        id, guild_id, shop_id, name, discount_percent, discount_target, stack_mode,
        scope, target_ids_json, starts_at, ends_at, is_active, created_by_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      input.id,
      input.guild_id,
      input.shop_id,
      input.name,
      input.discount_percent,
      input.discount_target,
      input.stack_mode,
      input.scope,
      input.target_ids_json,
      input.starts_at,
      input.ends_at,
      input.is_active,
      input.created_by_id,
      now,
      now,
    )
    .run();
}

export async function toggleEventActive(
  db: D1Database,
  guildId: string,
  shopId: string,
  eventId: string,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT is_active FROM events WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, eventId)
    .first<{ is_active: number }>();
  if (!row) return false;
  const next = row.is_active === 1 ? 0 : 1;
  await db
    .prepare('UPDATE events SET is_active = ?, updated_at = ? WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(next, nowEpoch(), guildId, shopId, eventId)
    .run();
  return next === 1;
}

export async function getEventById(
  db: D1Database,
  guildId: string,
  shopId: string,
  eventId: string,
): Promise<EventRow | null> {
  return db
    .prepare('SELECT * FROM events WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, eventId)
    .first<EventRow>();
}

export async function updateEvent(
  db: D1Database,
  guildId: string,
  shopId: string,
  eventId: string,
  patch: {
    name: string;
    discount_percent: number;
    discount_target: DiscountTarget;
    stack_mode: StackMode;
    starts_at: number | null;
    ends_at: number | null;
  },
): Promise<void> {
  await db
    .prepare(
      `UPDATE events
       SET name = ?, discount_percent = ?, discount_target = ?, stack_mode = ?,
           starts_at = ?, ends_at = ?, updated_at = ?
       WHERE guild_id = ? AND shop_id = ? AND id = ?`,
    )
    .bind(
      patch.name,
      patch.discount_percent,
      patch.discount_target,
      patch.stack_mode,
      patch.starts_at,
      patch.ends_at,
      nowEpoch(),
      guildId,
      shopId,
      eventId,
    )
    .run();
}

export async function deleteEvent(
  db: D1Database,
  guildId: string,
  shopId: string,
  eventId: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM events WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, eventId)
    .run();
}

