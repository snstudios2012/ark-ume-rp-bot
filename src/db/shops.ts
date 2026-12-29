import { nowEpoch, SHOP_DEFAULTS } from '../config';
import type { StackMode } from '../services/pricing';

export interface ShopRow {
  id: string;
  guild_id: string;
  name: string;
  order_prefix: string;
  owner_type: 'role' | 'player';
  owner_id: string;
  payment_type: string;
  delivery_type: string;
  catalog_channel_id: string;
  orders_category_id: string;
  logs_channel_id: string;
  is_active: number;
  default_stack_mode: StackMode;
  max_open_tickets_per_buyer: number;
  max_lines_per_ticket: number;
  max_qty_per_line: number;
  override_wait_hours: number;
  draft_reminder_hours: number;
  banner_url: string | null;
  assets_channel_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface CreateShopInput {
  id: string;
  guildId: string;
  name: string;
  orderPrefix: string;
  ownerType: 'role' | 'player';
  ownerId: string;
  catalogChannelId: string;
  ordersCategoryId: string;
  logsChannelId: string;
  defaultStackMode?: StackMode;
  maxOpenTicketsPerBuyer?: number;
  maxLinesPerTicket?: number;
  maxQtyPerLine?: number;
  overrideWaitHours?: number;
  draftReminderHours?: number;
  bannerUrl?: string | null;
  assetsChannelId?: string | null;
}

export async function createShop(db: D1Database, input: CreateShopInput): Promise<ShopRow> {
  const now = nowEpoch();
  const row: ShopRow = {
    id: input.id,
    guild_id: input.guildId,
    name: input.name,
    order_prefix: input.orderPrefix.toUpperCase(),
    owner_type: input.ownerType,
    owner_id: input.ownerId,
    payment_type: SHOP_DEFAULTS.paymentType,
    delivery_type: SHOP_DEFAULTS.deliveryType,
    catalog_channel_id: input.catalogChannelId,
    orders_category_id: input.ordersCategoryId,
    logs_channel_id: input.logsChannelId,
    is_active: 1,
    default_stack_mode: input.defaultStackMode ?? SHOP_DEFAULTS.defaultStackMode,
    max_open_tickets_per_buyer:
      input.maxOpenTicketsPerBuyer ?? SHOP_DEFAULTS.maxOpenTicketsPerBuyer,
    max_lines_per_ticket: input.maxLinesPerTicket ?? SHOP_DEFAULTS.maxLinesPerTicket,
    max_qty_per_line: input.maxQtyPerLine ?? SHOP_DEFAULTS.maxQtyPerLine,
    override_wait_hours: input.overrideWaitHours ?? SHOP_DEFAULTS.overrideWaitHours,
    draft_reminder_hours: input.draftReminderHours ?? SHOP_DEFAULTS.draftReminderHours,
    banner_url: input.bannerUrl ?? null,
    assets_channel_id: input.assetsChannelId ?? null,
    created_at: now,
    updated_at: now,
  };

  await db
    .prepare(
      `INSERT INTO shops (
        id, guild_id, name, order_prefix, owner_type, owner_id,
        payment_type, delivery_type, catalog_channel_id, orders_category_id, logs_channel_id,
        is_active, default_stack_mode, max_open_tickets_per_buyer, max_lines_per_ticket,
        max_qty_per_line, override_wait_hours, draft_reminder_hours, banner_url, assets_channel_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.id,
      row.guild_id,
      row.name,
      row.order_prefix,
      row.owner_type,
      row.owner_id,
      row.payment_type,
      row.delivery_type,
      row.catalog_channel_id,
      row.orders_category_id,
      row.logs_channel_id,
      row.is_active,
      row.default_stack_mode,
      row.max_open_tickets_per_buyer,
      row.max_lines_per_ticket,
      row.max_qty_per_line,
      row.override_wait_hours,
      row.draft_reminder_hours,
      row.banner_url,
      row.assets_channel_id,
      row.created_at,
      row.updated_at,
    )
    .run();

  return row;
}

export async function getShopById(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<ShopRow | null> {
  return db
    .prepare('SELECT * FROM shops WHERE guild_id = ? AND id = ?')
    .bind(guildId, shopId)
    .first<ShopRow>();
}

export async function getShopByPrefix(
  db: D1Database,
  guildId: string,
  prefix: string,
): Promise<ShopRow | null> {
  return db
    .prepare('SELECT * FROM shops WHERE guild_id = ? AND order_prefix = ?')
    .bind(guildId, prefix.toUpperCase())
    .first<ShopRow>();
}

export async function listShopsByGuild(
  db: D1Database,
  guildId: string,
): Promise<ShopRow[]> {
  const res = await db
    .prepare('SELECT * FROM shops WHERE guild_id = ? AND is_active = 1 ORDER BY name ASC')
    .bind(guildId)
    .all<ShopRow>();
  return res.results;
}

export async function updateShopConfig(
  db: D1Database,
  guildId: string,
  shopId: string,
  patch: Partial<{
    ownerType: 'role' | 'player';
    ownerId: string;
    catalogChannelId: string;
    ordersCategoryId: string;
    logsChannelId: string;
    defaultStackMode: StackMode;
    maxOpenTicketsPerBuyer: number;
    maxLinesPerTicket: number;
    maxQtyPerLine: number;
    overrideWaitHours: number;
    draftReminderHours: number;
    bannerUrl: string | null;
    assetsChannelId: string | null;
  }>,
): Promise<void> {
  const sets: string[] = ['updated_at = ?'];
  const params: unknown[] = [nowEpoch()];

  if (patch.bannerUrl !== undefined) {
    sets.push('banner_url = ?');
    params.push(patch.bannerUrl);
  }
  if (patch.assetsChannelId !== undefined) {
    sets.push('assets_channel_id = ?');
    params.push(patch.assetsChannelId);
  }

  if (patch.ownerType !== undefined && patch.ownerId !== undefined) {
    sets.push('owner_type = ?', 'owner_id = ?');
    params.push(patch.ownerType, patch.ownerId);
  }
  if (patch.catalogChannelId !== undefined) {
    sets.push('catalog_channel_id = ?');
    params.push(patch.catalogChannelId);
  }
  if (patch.ordersCategoryId !== undefined) {
    sets.push('orders_category_id = ?');
    params.push(patch.ordersCategoryId);
  }
  if (patch.logsChannelId !== undefined) {
    sets.push('logs_channel_id = ?');
    params.push(patch.logsChannelId);
  }
  if (patch.defaultStackMode !== undefined) {
    sets.push('default_stack_mode = ?');
    params.push(patch.defaultStackMode);
  }
  if (patch.maxOpenTicketsPerBuyer !== undefined) {
    sets.push('max_open_tickets_per_buyer = ?');
    params.push(patch.maxOpenTicketsPerBuyer);
  }
  if (patch.maxLinesPerTicket !== undefined) {
    sets.push('max_lines_per_ticket = ?');
    params.push(patch.maxLinesPerTicket);
  }
  if (patch.maxQtyPerLine !== undefined) {
    sets.push('max_qty_per_line = ?');
    params.push(patch.maxQtyPerLine);
  }
  if (patch.overrideWaitHours !== undefined) {
    sets.push('override_wait_hours = ?');
    params.push(patch.overrideWaitHours);
  }
  if (patch.draftReminderHours !== undefined) {
    sets.push('draft_reminder_hours = ?');
    params.push(patch.draftReminderHours);
  }

  params.push(guildId, shopId);
  await db
    .prepare(`UPDATE shops SET ${sets.join(', ')} WHERE guild_id = ? AND id = ?`)
    .bind(...params)
    .run();
}

export async function deleteOrDeactivateShop(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<'deleted' | 'deactivated'> {
  const hasOrder = await db
    .prepare('SELECT 1 AS x FROM orders WHERE guild_id = ? AND shop_id = ? LIMIT 1')
    .bind(guildId, shopId)
    .first<{ x: number }>();

  if (hasOrder) {
    await db
      .prepare('UPDATE shops SET is_active = 0, updated_at = ? WHERE guild_id = ? AND id = ?')
      .bind(nowEpoch(), guildId, shopId)
      .run();
    return 'deactivated';
  }

  await db.batch([
    db.prepare('DELETE FROM bundle_items WHERE bundle_id IN (SELECT id FROM bundles WHERE guild_id = ? AND shop_id = ?)').bind(guildId, shopId),
    db.prepare('DELETE FROM bundles WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM items WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM categories WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM events WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM order_counters WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM shops WHERE guild_id = ? AND id = ?').bind(guildId, shopId),
  ]);
  return 'deleted';
}

export async function forceDeleteShop(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE guild_id = ? AND shop_id = ?)').bind(guildId, shopId),
    db.prepare('DELETE FROM orders WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM bundle_items WHERE bundle_id IN (SELECT id FROM bundles WHERE guild_id = ? AND shop_id = ?)').bind(guildId, shopId),
    db.prepare('DELETE FROM bundles WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM items WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM categories WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM events WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM order_counters WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM import_drafts WHERE guild_id = ? AND shop_id = ?').bind(guildId, shopId),
    db.prepare('DELETE FROM shops WHERE guild_id = ? AND id = ?').bind(guildId, shopId),
  ]);
}

