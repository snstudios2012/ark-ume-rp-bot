import { nowEpoch } from '../config';

export type CatalogStatus = 'available' | 'out_of_stock' | 'discontinued';
export type QualityMode = 'single' | 'dual';
export type FeeRule = 'sum' | 'fixed' | 'percent_off';

export interface CategoryRow {
  id: string;
  guild_id: string;
  shop_id: string;
  name: string;
  sort_order: number;
  is_active: number;
  catalog_message_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface ItemRow {
  id: string;
  guild_id: string;
  shop_id: string;
  category_id: string;
  item_key: string;
  name: string;
  quality_mode: QualityMode;
  quality_label?: string | null;
  stats_note?: string | null;
  status: CatalogStatus;
  mats_prim_json: string;
  fees_prim_json: string;
  mats_hq_json: string | null;
  fees_hq_json: string | null;
  image_url: string | null;
  asset_channel_id: string | null;
  asset_message_id: string | null;
  stock_qty: number | null;
  created_at: number;
  updated_at: number;
}

export interface BundleRow {
  id: string;
  guild_id: string;
  shop_id: string;
  category_id: string;
  bundle_key: string;
  name: string;
  quality_mode: QualityMode;
  status: CatalogStatus;
  fee_rule: FeeRule;
  fixed_fees_json: string | null;
  percent_off: number | null;
  image_url: string | null;
  asset_channel_id: string | null;
  asset_message_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface BundleItemRow {
  bundle_id: string;
  item_id: string;
  qty: number;
}

export async function listCategories(
  db: D1Database,
  guildId: string,
  shopId: string,
): Promise<CategoryRow[]> {
  const res = await db
    .prepare(
      `SELECT * FROM categories
       WHERE guild_id = ? AND shop_id = ? AND is_active = 1
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .bind(guildId, shopId)
    .all<CategoryRow>();
  return res.results;
}

export async function createCategory(
  db: D1Database,
  guildId: string,
  shopId: string,
  name: string,
): Promise<CategoryRow> {
  const now = nowEpoch();
  const id = crypto.randomUUID();
  const row: CategoryRow = {
    id,
    guild_id: guildId,
    shop_id: shopId,
    name: name.trim(),
    sort_order: 0,
    is_active: 1,
    catalog_message_id: null,
    created_at: now,
    updated_at: now,
  };
  await db
    .prepare(
      `INSERT INTO categories (id, guild_id, shop_id, name, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(row.id, row.guild_id, row.shop_id, row.name, row.sort_order, now, now)
    .run();
  return row;
}

export async function listItemsByShop(
  db: D1Database,
  guildId: string,
  shopId: string,
  includeDiscontinued = false,
): Promise<ItemRow[]> {
  const sql = includeDiscontinued
    ? 'SELECT * FROM items WHERE guild_id = ? AND shop_id = ? ORDER BY name ASC'
    : `SELECT * FROM items WHERE guild_id = ? AND shop_id = ? AND status != 'discontinued' ORDER BY name ASC`;
  const res = await db.prepare(sql).bind(guildId, shopId).all<ItemRow>();
  return res.results;
}

export async function createItem(
  db: D1Database,
  input: Omit<ItemRow, 'created_at' | 'updated_at'>,
): Promise<void> {
  const now = nowEpoch();
  await db
    .prepare(
      `INSERT INTO items (
        id, guild_id, shop_id, category_id, item_key, name, quality_mode, quality_label, stats_note, status,
        mats_prim_json, fees_prim_json, mats_hq_json, fees_hq_json,
        image_url, asset_channel_id, asset_message_id, stock_qty, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      input.id,
      input.guild_id,
      input.shop_id,
      input.category_id,
      input.item_key,
      input.name,
      input.quality_mode,
      input.quality_label ?? null,
      input.stats_note ?? null,
      input.status,
      input.mats_prim_json,
      input.fees_prim_json,
      input.mats_hq_json,
      input.fees_hq_json,
      input.image_url,
      input.asset_channel_id,
      input.asset_message_id,
      input.stock_qty,
      now,
      now,
    )
    .run();
}

export async function listBundlesByShop(
  db: D1Database,
  guildId: string,
  shopId: string,
  includeDiscontinued = false,
): Promise<BundleRow[]> {
  const sql = includeDiscontinued
    ? 'SELECT * FROM bundles WHERE guild_id = ? AND shop_id = ? ORDER BY name ASC'
    : `SELECT * FROM bundles WHERE guild_id = ? AND shop_id = ? AND status != 'discontinued' ORDER BY name ASC`;
  const res = await db.prepare(sql).bind(guildId, shopId).all<BundleRow>();
  return res.results;
}

export async function listBundleItems(
  db: D1Database,
  bundleIds: string[],
): Promise<BundleItemRow[]> {
  if (bundleIds.length === 0) return [];
  const placeholders = bundleIds.map(() => '?').join(', ');
  const res = await db
    .prepare(`SELECT bundle_id, item_id, qty FROM bundle_items WHERE bundle_id IN (${placeholders})`)
    .bind(...bundleIds)
    .all<BundleItemRow>();
  return res.results;
}

export function slugifyKey(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return base || `item_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getItemById(
  db: D1Database,
  guildId: string,
  shopId: string,
  itemId: string,
): Promise<ItemRow | null> {
  return db
    .prepare('SELECT * FROM items WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, itemId)
    .first<ItemRow>();
}

export async function updateItem(
  db: D1Database,
  guildId: string,
  shopId: string,
  itemId: string,
  patch: {
    name: string;
    quality_mode: QualityMode;
    quality_label?: string | null;
    stats_note?: string | null;
    status: CatalogStatus;
    mats_prim_json: string;
    fees_prim_json: string;
    image_url?: string | null;
  },
): Promise<void> {
  const qLabel = patch.quality_label ?? null;
  const sNote = patch.stats_note ?? null;
  if (patch.image_url !== undefined) {
    await db
      .prepare(
        `UPDATE items
         SET name = ?, quality_mode = ?, quality_label = ?, stats_note = ?, status = ?, mats_prim_json = ?, fees_prim_json = ?, image_url = ?, updated_at = ?
         WHERE guild_id = ? AND shop_id = ? AND id = ?`,
      )
      .bind(
        patch.name,
        patch.quality_mode,
        qLabel,
        sNote,
        patch.status,
        patch.mats_prim_json,
        patch.fees_prim_json,
        patch.image_url,
        nowEpoch(),
        guildId,
        shopId,
        itemId,
      )
      .run();
    return;
  }
  await db
    .prepare(
      `UPDATE items
       SET name = ?, quality_mode = ?, quality_label = ?, stats_note = ?, status = ?, mats_prim_json = ?, fees_prim_json = ?, updated_at = ?
       WHERE guild_id = ? AND shop_id = ? AND id = ?`,
    )
    .bind(
      patch.name,
      patch.quality_mode,
      qLabel,
      sNote,
      patch.status,
      patch.mats_prim_json,
      patch.fees_prim_json,
      nowEpoch(),
      guildId,
      shopId,
      itemId,
    )
    .run();
}

export async function setItemImage(
  db: D1Database,
  guildId: string,
  shopId: string,
  itemId: string,
  imageUrl: string,
  assetChannelId: string | null,
  assetMessageId: string | null,
): Promise<void> {
  await db
    .prepare(
      `UPDATE items
       SET image_url = ?, asset_channel_id = ?, asset_message_id = ?, updated_at = ?
       WHERE guild_id = ? AND shop_id = ? AND id = ?`,
    )
    .bind(imageUrl, assetChannelId, assetMessageId, nowEpoch(), guildId, shopId, itemId)
    .run();
}

export async function createBundleWithItems(
  db: D1Database,
  bundle: Omit<BundleRow, 'created_at' | 'updated_at'>,
  items: Array<{ itemId: string; qty: number }>,
): Promise<void> {
  const now = nowEpoch();
  const stmts = [
    db
      .prepare(
        `INSERT INTO bundles (
          id, guild_id, shop_id, category_id, bundle_key, name, quality_mode, status,
          fee_rule, fixed_fees_json, percent_off, image_url, asset_channel_id, asset_message_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        bundle.id,
        bundle.guild_id,
        bundle.shop_id,
        bundle.category_id,
        bundle.bundle_key,
        bundle.name,
        bundle.quality_mode,
        bundle.status,
        bundle.fee_rule,
        bundle.fixed_fees_json,
        bundle.percent_off,
        bundle.image_url,
        bundle.asset_channel_id,
        bundle.asset_message_id,
        now,
        now,
      ),
    ...items.map((it) =>
      db
        .prepare('INSERT INTO bundle_items (bundle_id, item_id, qty) VALUES (?, ?, ?)')
        .bind(bundle.id, it.itemId, it.qty),
    ),
  ];
  await db.batch(stmts);
}

export async function deleteItemIfUnused(
  db: D1Database,
  guildId: string,
  shopId: string,
  itemId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const inBundle = await db
    .prepare('SELECT 1 AS x FROM bundle_items WHERE item_id = ? LIMIT 1')
    .bind(itemId)
    .first<{ x: number }>();
  if (inBundle) {
    return { ok: false, reason: 'This item is linked to a bundle. Mark it **Discontinued** instead.' };
  }

  const inOrder = await db
    .prepare(
      `SELECT 1 AS x FROM order_items WHERE guild_id = ? AND kind = 'item' AND ref_id = ? LIMIT 1`,
    )
    .bind(guildId, itemId)
    .first<{ x: number }>();
  if (inOrder) {
    return { ok: false, reason: 'This item has past order history. Mark it **Discontinued** instead.' };
  }

  await db
    .prepare('DELETE FROM items WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, itemId)
    .run();
  return { ok: true };
}

export async function deleteBundleIfUnused(
  db: D1Database,
  guildId: string,
  shopId: string,
  bundleId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const inOrder = await db
    .prepare(
      `SELECT 1 AS x FROM order_items WHERE guild_id = ? AND kind = 'bundle' AND ref_id = ? LIMIT 1`,
    )
    .bind(guildId, bundleId)
    .first<{ x: number }>();
  if (inOrder) {
    return {
      ok: false,
      reason: 'This bundle has past order history. Mark it **Discontinued** instead.',
    };
  }

  await db.batch([
    db.prepare('DELETE FROM bundle_items WHERE bundle_id = ?').bind(bundleId),
    db
      .prepare('DELETE FROM bundles WHERE guild_id = ? AND shop_id = ? AND id = ?')
      .bind(guildId, shopId, bundleId),
  ]);
  return { ok: true };
}

export async function getBundleById(
  db: D1Database,
  guildId: string,
  shopId: string,
  bundleId: string,
): Promise<BundleRow | null> {
  return db
    .prepare('SELECT * FROM bundles WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, bundleId)
    .first<BundleRow>();
}

export async function updateBundle(
  db: D1Database,
  guildId: string,
  shopId: string,
  bundleId: string,
  patch: {
    name: string;
    status: CatalogStatus;
    fee_rule: FeeRule;
    percent_off: number | null;
    fixed_fees_json: string | null;
  },
): Promise<void> {
  await db
    .prepare(
      `UPDATE bundles
       SET name = ?, status = ?, fee_rule = ?, percent_off = ?, fixed_fees_json = ?, updated_at = ?
       WHERE guild_id = ? AND shop_id = ? AND id = ?`,
    )
    .bind(
      patch.name,
      patch.status,
      patch.fee_rule,
      patch.percent_off,
      patch.fixed_fees_json,
      nowEpoch(),
      guildId,
      shopId,
      bundleId,
    )
    .run();
}

export async function getCategoryById(
  db: D1Database,
  guildId: string,
  shopId: string,
  categoryId: string,
): Promise<CategoryRow | null> {
  return db
    .prepare('SELECT * FROM categories WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, categoryId)
    .first<CategoryRow>();
}

export async function updateCategoryName(
  db: D1Database,
  guildId: string,
  shopId: string,
  categoryId: string,
  name: string,
): Promise<void> {
  await db
    .prepare(
      'UPDATE categories SET name = ?, updated_at = ? WHERE guild_id = ? AND shop_id = ? AND id = ?',
    )
    .bind(name.trim(), nowEpoch(), guildId, shopId, categoryId)
    .run();
}

export async function deleteCategoryIfEmpty(
  db: D1Database,
  guildId: string,
  shopId: string,
  categoryId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const hasItem = await db
    .prepare('SELECT 1 AS x FROM items WHERE guild_id = ? AND shop_id = ? AND category_id = ? LIMIT 1')
    .bind(guildId, shopId, categoryId)
    .first<{ x: number }>();
  if (hasItem) {
    return {
      ok: false,
      reason: 'This category still has items. Delete or move them first.',
    };
  }
  const hasBundle = await db
    .prepare('SELECT 1 AS x FROM bundles WHERE guild_id = ? AND shop_id = ? AND category_id = ? LIMIT 1')
    .bind(guildId, shopId, categoryId)
    .first<{ x: number }>();
  if (hasBundle) {
    return {
      ok: false,
      reason: 'This category still has bundles. Delete them first.',
    };
  }
  await db
    .prepare('DELETE FROM categories WHERE guild_id = ? AND shop_id = ? AND id = ?')
    .bind(guildId, shopId, categoryId)
    .run();
  return { ok: true };
}


