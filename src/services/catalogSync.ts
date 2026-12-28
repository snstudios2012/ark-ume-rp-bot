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

export async function postOrSyncCatalog(
  token: string,
  db: D1Database,
  shop: ShopRow,
): Promise<void> {
  const categories = await listCategories(db, shop.guild_id, shop.id);
  if (categories.length === 0) {
    await discordFetch(token, `/channels/${shop.catalog_channel_id}/messages`, {
      method: 'POST',
      body: JSON.stringify(buildEmptyCatalogPayload(shop)),
    });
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

  // Discord allows up to 10 embeds per message; keep persistent Order + Manage at bottom.
  await discordFetch(token, `/channels/${shop.catalog_channel_id}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      embeds: embeds.slice(0, 10),
      components: [buildCatalogActionRow(shop.id)],
    }),
  });
}
