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

async function postOrEditMessage(
  token: string,
  channelId: string,
  existingMessageId: string | null | undefined,
  payload: Record<string, unknown>,
): Promise<string> {
  if (existingMessageId) {
    try {
      await discordFetch(token, `/channels/${channelId}/messages/${existingMessageId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return existingMessageId;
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
