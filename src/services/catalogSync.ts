import {
  listBundleItems,
  listBundlesByShop,
  listCategories,
  listItemsByShop,
} from '../db/catalog';
import type { ShopRow } from '../db/shops';
import { discordFetch } from '../discord/api';
import {
  buildCatalogActionRow,
  buildCategoryEmbed,
  buildEmptyCatalogPayload,
} from '../ui/catalog';

interface ChannelMsg {
  id: string;
  author?: { id: string; bot?: boolean };
  components?: Array<{
    components?: Array<{ custom_id?: string }>;
  }>;
}

function isShopCatalogMessage(msg: ChannelMsg, shopId: string): boolean {
  const targetOrderId = `sc:order:${shopId}`;
  for (const row of msg.components ?? []) {
    for (const c of row.components ?? []) {
      if (c.custom_id === targetOrderId) return true;
    }
  }
  return false;
}

async function findExistingCatalogMessageId(
  token: string,
  channelId: string,
  shopId: string,
): Promise<string | null> {
  try {
    const messages = await discordFetch<ChannelMsg[]>(
      token,
      `/channels/${channelId}/messages?limit=15`,
    );
    const matching = messages.filter((m) => isShopCatalogMessage(m, shopId));
    if (matching.length === 0) return null;

    // Keep the most recent matching message, delete any older duplicates.
    const [keep, ...extras] = matching;
    for (const extra of extras) {
      await discordFetch(token, `/channels/${channelId}/messages/${extra.id}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
    return keep.id;
  } catch {
    return null;
  }
}

async function postOrEditMessage(
  token: string,
  channelId: string,
  shopId: string,
  existingMessageId: string | null | undefined,
  payload: Record<string, unknown>,
): Promise<string> {
  let targetId = existingMessageId ?? null;
  if (!targetId) {
    targetId = await findExistingCatalogMessageId(token, channelId, shopId);
  }

  if (targetId) {
    try {
      await discordFetch(token, `/channels/${channelId}/messages/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return targetId;
    } catch {
      // Fall back to posting a fresh message if the old one was deleted or inaccessible.
    }
  }

  const created = await discordFetch<{ id: string }>(
    token,
    `/channels/${channelId}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return created.id;
}

export async function postOrSyncCatalog(
  token: string,
  db: D1Database,
  shop: ShopRow,
): Promise<void> {
  const categories = await listCategories(db, shop.guild_id, shop.id);
  if (categories.length === 0) {
    await postOrEditMessage(
      token,
      shop.catalog_channel_id,
      shop.id,
      null,
      buildEmptyCatalogPayload(shop),
    );
    return;
  }

  const [items, bundles] = await Promise.all([
    listItemsByShop(db, shop.guild_id, shop.id, false),
    listBundlesByShop(db, shop.guild_id, shop.id, false),
  ]);
  const bundleItems = await listBundleItems(
    db,
    bundles.map((b) => b.id),
  );
  const allItemsById = new Map(items.map((i) => [i.id, i]));

  const embeds: Array<Record<string, unknown>> = [];
  if (shop.banner_url) {
    embeds.push({
      title: shop.name,
      image: { url: shop.banner_url },
    });
  }
  for (const cat of categories) {
    embeds.push(
      buildCategoryEmbed(
        cat,
        items.filter((i) => i.category_id === cat.id),
        bundles.filter((b) => b.category_id === cat.id),
        bundleItems,
        allItemsById,
      ),
    );
  }

  const anchorCategory = categories[0];
  const payload = {
    embeds: embeds.slice(0, 10),
    components: [buildCatalogActionRow(shop.id)],
  };

  const messageId = await postOrEditMessage(
    token,
    shop.catalog_channel_id,
    shop.id,
    anchorCategory.catalog_message_id,
    payload,
  );

  if (messageId !== anchorCategory.catalog_message_id) {
    await db
      .prepare('UPDATE categories SET catalog_message_id = ? WHERE guild_id = ? AND id = ?')
      .bind(messageId, shop.guild_id, anchorCategory.id)
      .run();
  }
}
