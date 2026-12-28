import { nowEpoch } from '../config';

export type OrderStatus =
  | 'draft'
  | 'awaiting_materials'
  | 'materials_submitted'
  | 'ready_for_pickup'
  | 'collected'
  | 'completed'
  | 'cancelled'
  | 'admin_closed';

export type CloseType =
  | 'buyer_confirmed'
  | 'owner_override'
  | 'cancelled'
  | 'admin_closed';

export const OPEN_ORDER_STATUSES: OrderStatus[] = [
  'draft',
  'awaiting_materials',
  'materials_submitted',
  'ready_for_pickup',
  'collected',
];

export interface OrderRow {
  id: string;
  guild_id: string;
  shop_id: string;
  order_code: string;
  ticket_channel_id: string | null;
  order_card_message_id: string | null;
  buyer_id: string;
  ign: string | null;
  vault_no: string | null;
  status: OrderStatus;
  claimed_by_id: string | null;
  edit_unlocked: number;
  draft_reminder_sent_at: number | null;
  last_activity_at: number;
  opened_at: number;
  submitted_at: number | null;
  materials_submitted_at: number | null;
  ready_at: number | null;
  picked_up_at: number | null;
  closed_at: number | null;
  closed_by_id: string | null;
  close_type: CloseType | null;
  close_reason: string | null;
  pricing_snapshot_json: string | null;
  preview_pricing_hash: string | null;
  transcript_channel_id: string | null;
  transcript_message_id: string | null;
  transcript_url: string | null;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  guild_id: string;
  kind: 'item' | 'bundle';
  ref_id: string;
  name_snapshot: string;
  quality: string | null;
  qty: number;
  mats_snapshot_json: string;
  fees_snapshot_json: string;
}

/** Atomically increment the per-(guild_id, shop_id) order counter and return the new sequence number. */
export async function nextOrderSequence(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO order_counters (guild_id, shop_id, next_seq)
       VALUES (?, ?, 1)
       ON CONFLICT (guild_id, shop_id) DO UPDATE SET
         next_seq = order_counters.next_seq + 1
       RETURNING next_seq`,
    )
    .bind(guildId, shopId)
    .first<{ next_seq: number }>();
  return row?.next_seq ?? 1;
}

export function formatOrderCode(prefix: string, seq: number): string {
  return `${prefix.toUpperCase()}-${String(seq).padStart(3, '0')}`;
}

export async function countBuyerOpenOrders(
  db: D1Database,
  guildId: string,
  shopId: string,
  buyerId: string,
): Promise<number> {
  const placeholders = OPEN_ORDER_STATUSES.map(() => '?').join(', ');
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM orders
       WHERE guild_id = ? AND shop_id = ? AND buyer_id = ? AND status IN (${placeholders})`,
    )
    .bind(guildId, shopId, buyerId, ...OPEN_ORDER_STATUSES)
    .first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

export async function createOrder(
  db: D1Database,
  input: {
    id: string;
    guildId: string;
    shopId: string;
    orderCode: string;
    buyerId: string;
    ticketChannelId: string | null;
  },
): Promise<OrderRow> {
  const now = nowEpoch();
  const row: OrderRow = {
    id: input.id,
    guild_id: input.guildId,
    shop_id: input.shopId,
    order_code: input.orderCode,
    ticket_channel_id: input.ticketChannelId,
    order_card_message_id: null,
    buyer_id: input.buyerId,
    ign: null,
    vault_no: null,
    status: 'draft',
    claimed_by_id: null,
    edit_unlocked: 0,
    draft_reminder_sent_at: null,
    last_activity_at: now,
    opened_at: now,
    submitted_at: null,
    materials_submitted_at: null,
    ready_at: null,
    picked_up_at: null,
    closed_at: null,
    closed_by_id: null,
    close_type: null,
    close_reason: null,
    pricing_snapshot_json: null,
    preview_pricing_hash: null,
    transcript_channel_id: null,
    transcript_message_id: null,
    transcript_url: null,
  };

  await db
    .prepare(
      `INSERT INTO orders (
        id, guild_id, shop_id, order_code, ticket_channel_id, buyer_id,
        status, edit_unlocked, last_activity_at, opened_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?)`,
    )
    .bind(
      row.id,
      row.guild_id,
      row.shop_id,
      row.order_code,
      row.ticket_channel_id,
      row.buyer_id,
      now,
      now,
    )
    .run();

  return row;
}

export async function getOrderById(
  db: D1Database,
  guildId: string,
  orderId: string,
): Promise<OrderRow | null> {
  return db
    .prepare('SELECT * FROM orders WHERE guild_id = ? AND id = ?')
    .bind(guildId, orderId)
    .first<OrderRow>();
}

export async function listOrderItems(
  db: D1Database,
  guildId: string,
  orderId: string,
): Promise<OrderItemRow[]> {
  const res = await db
    .prepare('SELECT * FROM order_items WHERE guild_id = ? AND order_id = ? ORDER BY id ASC')
    .bind(guildId, orderId)
    .all<OrderItemRow>();
  return res.results;
}

export async function addOrderItem(
  db: D1Database,
  input: Omit<OrderItemRow, 'id'>,
): Promise<void> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO order_items (
        id, order_id, guild_id, kind, ref_id, name_snapshot, quality, qty,
        mats_snapshot_json, fees_snapshot_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.order_id,
      input.guild_id,
      input.kind,
      input.ref_id,
      input.name_snapshot,
      input.quality,
      input.qty,
      input.mats_snapshot_json,
      input.fees_snapshot_json,
    )
    .run();
}

export async function removeOrderItem(
  db: D1Database,
  guildId: string,
  orderId: string,
  orderItemId: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM order_items WHERE guild_id = ? AND order_id = ? AND id = ?')
    .bind(guildId, orderId, orderItemId)
    .run();
}

export async function updateOrderFields(
  db: D1Database,
  guildId: string,
  orderId: string,
  fields: Partial<
    Pick<
      OrderRow,
      | 'ticket_channel_id'
      | 'order_card_message_id'
      | 'ign'
      | 'vault_no'
      | 'status'
      | 'claimed_by_id'
      | 'edit_unlocked'
      | 'draft_reminder_sent_at'
      | 'last_activity_at'
      | 'submitted_at'
      | 'materials_submitted_at'
      | 'ready_at'
      | 'picked_up_at'
      | 'closed_at'
      | 'closed_by_id'
      | 'close_type'
      | 'close_reason'
      | 'pricing_snapshot_json'
      | 'preview_pricing_hash'
      | 'transcript_channel_id'
      | 'transcript_message_id'
      | 'transcript_url'
    >
  >,
): Promise<void> {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;

  const sets = entries.map(([k]) => `${k} = ?`);
  const values = entries.map(([, v]) => v);
  values.push(guildId, orderId);

  await db
    .prepare(`UPDATE orders SET ${sets.join(', ')} WHERE guild_id = ? AND id = ?`)
    .bind(...values)
    .run();
}
