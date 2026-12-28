import type { Env } from '../config';
import {
  type CatalogStatus,
  createCategory,
  createItem,
  listCategories,
  type QualityMode,
  slugifyKey,
} from '../db/catalog';
import { getShopById } from '../db/shops';
import { canManageShop } from '../discord/permissions';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import { postOrSyncCatalog } from '../services/catalogSync';
import { parseResourceList } from '../services/resources';
import { buildManageMenuPayload, ComponentType } from '../ui/catalog';

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) {
      return row.component.value ?? '';
    }
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) {
        return c.value ?? '';
      }
    }
  }
  return '';
}

export async function handleManageComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId) {
    return ephemeralReply('This action can only be used inside a server.');
  }

  // sc:manage:<shopId>
  if (customId.startsWith('sc:manage:')) {
    const shopId = customId.slice('sc:manage:'.length);
    const shop = await getShopById(env.DB, guildId, shopId);
    if (!shop) return ephemeralReply('Shop not found in this server.');
    if (!canManageShop(interaction, shop)) {
      return ephemeralReply('Shop Owner only.');
    }
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: buildManageMenuPayload(shop),
    });
  }

  // sc:mgr:<action>:<shopId>
  const parts = customId.split(':');
  const action = parts[2];
  const shopId = parts[3];
  if (!action || !shopId) {
    return ephemeralReply('Invalid Manage action.');
  }

  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found in this server.');
  if (!canManageShop(interaction, shop)) {
    return ephemeralReply('Shop Owner only.');
  }

  if (action === 'add_cat') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:add_cat:${shop.id}`,
        title: 'Add Category',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'name',
                label: 'Category Name',
                style: 1,
                required: true,
                max_length: 80,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'add_item') {
    const categories = await listCategories(env.DB, guildId, shop.id);
    if (categories.length === 0) {
      return ephemeralReply('Please add at least one category first using **Add Category**.');
    }
    const firstCat = categories[0];
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:add_item:${shop.id}:${firstCat.id}`,
        title: `Add Item (${firstCat.name})`.slice(0, 45),
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'name',
                label: 'Item Name',
                style: 1,
                required: true,
                max_length: 80,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'quality_mode',
                label: 'Quality Mode (single or dual)',
                style: 1,
                required: false,
                value: 'single',
                max_length: 10,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'status',
                label: 'Status (available/out_of_stock/discontinued)',
                style: 1,
                required: false,
                value: 'available',
                max_length: 20,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'mats',
                label: 'Materials (one per line: 10x Resource)',
                style: 2,
                required: false,
                placeholder: '10x Metal Ingot\n5x Cementing Paste',
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'fees',
                label: 'Fees (one per line: 5x Resource)',
                style: 2,
                required: false,
                placeholder: '5x Element\n25x Ingots',
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'sync') {
    ctx.waitUntil(
      postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch((err) => {
        console.error('Catalog sync failed:', err);
      }),
    );
    return ephemeralReply(`Syncing **${shop.name}** catalog in <#${shop.catalog_channel_id}>.`);
  }

  return ephemeralReply(`**${action}** flow will be expanded next.`);
}

export async function handleManageModal(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId) {
    return ephemeralReply('This modal can only be used inside a server.');
  }

  const parts = customId.split(':');
  const modalAction = parts[2];
  const shopId = parts[3];
  const categoryId = parts[4];

  if (!modalAction || !shopId) {
    return ephemeralReply('Invalid modal submission.');
  }

  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found in this server.');
  if (!canManageShop(interaction, shop)) {
    return ephemeralReply('Shop Owner only.');
  }

  if (modalAction === 'add_cat') {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Category name cannot be empty.');
    const cat = await createCategory(env.DB, guildId, shop.id, name);
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Added category **${cat.name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'add_item' && categoryId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Item name cannot be empty.');

    const qualityRaw = getModalValue(interaction, 'quality_mode').trim().toLowerCase();
    const qualityMode: QualityMode = qualityRaw === 'dual' ? 'dual' : 'single';

    const statusRaw = getModalValue(interaction, 'status').trim().toLowerCase();
    const status: CatalogStatus =
      statusRaw === 'out_of_stock' || statusRaw === 'discontinued'
        ? statusRaw
        : 'available';

    const mats = parseResourceList(getModalValue(interaction, 'mats'));
    const fees = parseResourceList(getModalValue(interaction, 'fees'));

    await createItem(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      category_id: categoryId,
      item_key: `${slugifyKey(name)}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      quality_mode: qualityMode,
      status,
      mats_prim_json: JSON.stringify(mats),
      fees_prim_json: JSON.stringify(fees),
      mats_hq_json: null,
      fees_hq_json: null,
      image_url: null,
      asset_channel_id: null,
      asset_message_id: null,
      stock_qty: null,
    });

    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Added item **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  return ephemeralReply('Unknown Manage modal submission.');
}
