import type { Env } from '../config';
import {
  type CatalogStatus,
  createBundleWithItems,
  createCategory,
  createItem,
  deleteBundleIfUnused,
  deleteCategoryIfEmpty,
  deleteItemIfUnused,
  type FeeRule,
  getBundleById,
  getCategoryById,
  getItemById,
  listBundlesByShop,
  listCategories,
  listItemsByShop,
  type QualityMode,
  setItemImage,
  slugifyKey,
  updateBundle,
  updateCategoryName,
  updateItem,
} from '../db/catalog';
import { listGuildCurrencies } from '../db/currencies';
import {
  createEvent,
  deleteEvent,
  getEventById,
  listShopEvents,
  toggleEventActive,
  updateEvent,
} from '../db/events';
import { getShopById } from '../db/shops';
import { canManageShop, getActorId } from '../discord/permissions';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import {
  normalizeExternalImageUrl,
  resolveAssetFromMessageLink,
} from '../services/assets';
import { postOrSyncCatalog } from '../services/catalogSync';
import type { DiscountTarget, StackMode } from '../services/pricing';
import { parseResourceJson, parseResourceList } from '../services/resources';
import { ButtonStyle, buildManageMenuPayload, ComponentType } from '../ui/catalog';
import { openAddItemPanel, openEditItemPanel } from './itemPanel';
import { openCreateEventPanel, openEditEventPanel } from './eventPanel';
import { buildImportInstructionsPayload } from './importPanel';

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) return row.component.value ?? '';
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) return c.value ?? '';
    }
  }
  return '';
}

function resourceMapToText(json: string | null | undefined): string {
  const entries = Object.entries(parseResourceJson(json));
  return entries.map(([k, v]) => `${v}x ${k}`).join('\n');
}

function buildItemModal(
  customId: string,
  title: string,
  defaults?: {
    name?: string;
    qualityMode?: QualityMode;
    status?: CatalogStatus;
    mats?: string;
    fees?: string;
  },
) {
  return jsonResponse({
    type: InteractionResponseType.MODAL,
    data: {
      custom_id: customId,
      title: title.slice(0, 45),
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
              value: defaults?.name ?? '',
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
              label: 'Has Quality? (no, or type quality name)',
              style: 1,
              required: false,
              value: defaults?.qualityMode ?? 'no',
              max_length: 20,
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
              value: defaults?.status ?? 'available',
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
              label: 'Required Materials (optional, one per line)',
              style: 2,
              required: false,
              value: defaults?.mats ?? '',
              placeholder: 'Name and quantity per line (optional)',
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'fees',
              label: 'Fees (optional, one per line)',
              style: 2,
              required: false,
              value: defaults?.fees ?? '',
              placeholder: 'Name and quantity per line (optional)',
            },
          ],
        },
      ],
    },
  });
}

export async function handleManageComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId) return ephemeralReply('This action can only be used inside a server.');

  if (customId.startsWith('sc:manage:')) {
    const shopId = customId.slice('sc:manage:'.length);
    const shop = await getShopById(env.DB, guildId, shopId);
    if (!shop) return ephemeralReply('Shop not found in this server.');
    if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: buildManageMenuPayload(shop),
    });
  }

  const parts = customId.split(':');
  const action = parts[2];
  const shopId = parts[3];
  const extraId = parts[4];
  if (!action || !shopId) return ephemeralReply('Invalid Manage action.');

  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found in this server.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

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
    if (categories.length > 1 && !extraId) {
      return jsonResponse({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          content: 'Select a category for the new item:',
          flags: 1 << 6,
          components: [
            {
              type: ComponentType.ACTION_ROW,
              components: [
                {
                  type: 3,
                  custom_id: `sc:mgr:add_item_cat:${shop.id}`,
                  placeholder: 'Choose category...',
                  options: categories.slice(0, 25).map((c) => ({
                    label: c.name.slice(0, 100),
                    value: c.id,
                  })),
                },
              ],
            },
          ],
        },
      });
    }
    const targetCat = categories.find((c) => c.id === extraId) ?? categories[0];
    return openAddItemPanel(shop.id, targetCat.id);
  }

  if (action === 'add_item_cat') {
    const catId = interaction.data?.values?.[0];
    if (!catId) return ephemeralReply('No category selected.');
    return openAddItemPanel(shop.id, catId);
  }

  if (action === 'edit_item') {
    const [items, bundles] = await Promise.all([
      listItemsByShop(env.DB, guildId, shop.id, true),
      listBundlesByShop(env.DB, guildId, shop.id, true),
    ]);
    const options: Array<{ label: string; value: string; description: string }> = [
      ...items.map((i) => ({
        label: i.name.slice(0, 100),
        value: `item:${i.id}`,
        description: `Item • ${i.status}`,
      })),
      ...bundles.map((b) => ({
        label: `📦 ${b.name}`.slice(0, 100),
        value: `bundle:${b.id}`,
        description: `Bundle • ${b.status}`,
      })),
    ];
    if (options.length === 0) return ephemeralReply('No items or bundles found to edit.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Select an item or bundle to edit:',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:edit_item_pick:${shop.id}`,
                placeholder: 'Choose item or bundle...',
                options: options.slice(0, 25),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'edit_item_pick') {
    const picked = interaction.data?.values?.[0];
    if (!picked) return ephemeralReply('Nothing selected.');
    if (picked.startsWith('bundle:')) {
      const bundleId = picked.slice('bundle:'.length);
      const bundle = await getBundleById(env.DB, guildId, shop.id, bundleId);
      if (!bundle) return ephemeralReply('Bundle not found.');
      const components: Array<{ type: number; components: unknown[] }> = [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'name',
              label: 'Bundle Name',
              style: 1,
              required: true,
              value: bundle.name,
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
              value: bundle.status,
            },
          ],
        },
      ];
      if (bundle.fee_rule === 'percent_off') {
        components.push({
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'percent_off',
              label: '% Off Fees',
              style: 1,
              required: true,
              value: bundle.percent_off !== null ? String(bundle.percent_off) : '',
            },
          ],
        });
      } else if (bundle.fee_rule === 'fixed') {
        components.push({
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'fixed_fees',
              label: 'Fixed Fees (one per line)',
              style: 2,
              required: true,
              value: resourceMapToText(bundle.fixed_fees_json),
            },
          ],
        });
      }
      return jsonResponse({
        type: InteractionResponseType.MODAL,
        data: {
          custom_id: `sc:modal:edit_bundle:${shop.id}:${bundle.id}`,
          title: `Edit ${bundle.name}`.slice(0, 45),
          components,
        },
      });
    }
    const itemId = picked.startsWith('item:') ? picked.slice('item:'.length) : picked;
    const item = await getItemById(env.DB, guildId, shop.id, itemId);
    if (!item) return ephemeralReply('Item not found.');
    return openEditItemPanel(item);
  }

  if (action === 'clone_item') {
    const items = await listItemsByShop(env.DB, guildId, shop.id, true);
    if (items.length === 0) return ephemeralReply('No items found to clone.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Select an item to clone:',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:clone_item_pick:${shop.id}`,
                placeholder: 'Choose item...',
                options: items.slice(0, 25).map((i) => ({
                  label: i.name.slice(0, 100),
                  value: i.id,
                })),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'clone_item_pick') {
    const itemId = interaction.data?.values?.[0];
    if (!itemId) return ephemeralReply('No item selected.');
    const src = await getItemById(env.DB, guildId, shop.id, itemId);
    if (!src) return ephemeralReply('Item not found.');
    const cloneName = `${src.name} (Copy)`;
    await createItem(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      category_id: src.category_id,
      item_key: `${slugifyKey(cloneName)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cloneName,
      quality_mode: src.quality_mode,
      status: src.status,
      mats_prim_json: src.mats_prim_json,
      fees_prim_json: src.fees_prim_json,
      mats_hq_json: src.mats_hq_json,
      fees_hq_json: src.fees_hq_json,
      image_url: src.image_url,
      asset_channel_id: src.asset_channel_id,
      asset_message_id: src.asset_message_id,
      stock_qty: src.stock_qty,
    });
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Cloned **${src.name}** as **${cloneName}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (action === 'bundle') {
    const items = await listItemsByShop(env.DB, guildId, shop.id, false);
    if (items.length < 2) {
      return ephemeralReply('Add at least 2 items first to create a bundle.');
    }
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Select 2 or more items to include in the bundle (qty 1 each):',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:bundle_pick:${shop.id}`,
                placeholder: 'Select items...',
                min_values: 2,
                max_values: Math.min(items.length, 10),
                options: items.slice(0, 25).map((i) => ({
                  label: i.name.slice(0, 100),
                  value: i.id,
                })),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'bundle_pick') {
    const selectedIds = interaction.data?.values ?? [];
    if (selectedIds.length < 2) return ephemeralReply('Select at least 2 items.');
    const shopItems = await listItemsByShop(env.DB, guildId, shop.id, false);
    const chosenNames = selectedIds
      .map((id) => shopItems.find((i) => i.id === id)?.name)
      .filter((n): n is string => Boolean(n));
    if (chosenNames.length < 2) return ephemeralReply('Select at least 2 valid items.');

    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        embeds: [
          {
            title: 'Create Bundle',
            description: 'Choose a fee rule below to finish creating this bundle.',
            fields: [
              {
                name: 'Selected Items',
                value: chosenNames.map((n) => `• ${n}`).join('\n').slice(0, 1024),
              },
            ],
          },
        ],
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:bundle_rule:${shop.id}`,
                placeholder: 'Select Fee Rule...',
                options: [
                  { label: 'Sum', value: 'sum', description: 'Normal total of item fees' },
                  { label: 'Fixed Fee', value: 'fixed', description: 'Set custom bundle fees' },
                  { label: '% Off', value: 'percent_off', description: 'Percentage discount on fees' },
                ],
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'bundle_rule') {
    const rule = (interaction.data?.values?.[0] ?? 'sum') as FeeRule;
    const components: Array<{ type: number; components: unknown[] }> = [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.TEXT_INPUT,
            custom_id: 'name',
            label: 'Bundle Name',
            style: 1,
            required: true,
          },
        ],
      },
    ];
    if (rule === 'percent_off') {
      components.push({
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.TEXT_INPUT,
            custom_id: 'percent_off',
            label: '% Off Fees',
            style: 1,
            required: true,
            placeholder: 'Enter number from 1 to 100',
          },
        ],
      });
    } else if (rule === 'fixed') {
      const currencies = await listGuildCurrencies(env.DB, guildId);
      if (currencies.length > 0) {
        const msg = (interaction as unknown as {
          message?: { embeds?: Array<{ fields?: Array<{ name: string; value: string }> }> };
        }).message;
        const selectedField =
          msg?.embeds?.[0]?.fields?.find((f) => f.name === 'Selected Items')?.value ?? '';
        return jsonResponse({
          type: InteractionResponseType.UPDATE_MESSAGE,
          data: {
            embeds: [
              {
                title: 'Create Bundle — Fixed Fee',
                description: 'Select 1 to 4 server currencies for this bundle’s fixed fees.',
                fields: [{ name: 'Selected Items', value: selectedField || 'None' }],
              },
            ],
            components: [
              {
                type: ComponentType.ACTION_ROW,
                components: [
                  {
                    type: 3,
                    custom_id: `sc:mgr:bundle_cur_pick:${shop.id}`,
                    placeholder: 'Select fee currency (1–4)...',
                    min_values: 1,
                    max_values: Math.min(currencies.length, 4),
                    options: currencies.slice(0, 25).map((c) => ({
                      label: c.slice(0, 100),
                      value: c.slice(0, 100),
                    })),
                  },
                ],
              },
            ],
          },
        });
      }
      components.push(
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'fixed_fee_name',
              label: 'Fee Name',
              style: 1,
              required: true,
              placeholder: 'Enter fee name',
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'fixed_fee_amount',
              label: 'Amount',
              style: 1,
              required: true,
              placeholder: 'Enter whole number amount',
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'fixed_fee_extra',
              label: 'Extra Fees (optional, one per line)',
              style: 2,
              required: false,
              placeholder: 'Name and quantity per line',
            },
          ],
        },
      );
    }
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:bundle:${shop.id}:${rule}`,
        title: 'Create Bundle',
        components,
      },
    });
  }

  if (action === 'bundle_cur_pick') {
    const picked = (interaction.data?.values ?? []).slice(0, 4);
    if (picked.length === 0) return ephemeralReply('Select at least 1 currency.');
    const components: Array<{ type: number; components: unknown[] }> = [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.TEXT_INPUT,
            custom_id: 'name',
            label: 'Bundle Name',
            style: 1,
            required: true,
          },
        ],
      },
      ...picked.map((cur, idx) => ({
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.TEXT_INPUT,
            custom_id: `cur_amt_${idx}`,
            label: `${cur}`.slice(0, 45),
            style: 1,
            required: true,
            placeholder: 'Enter whole number amount',
          },
        ],
      })),
    ];
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:bundle_fixed:${shop.id}:${picked.join('|')}`.slice(0, 100),
        title: 'Create Fixed Fee Bundle',
        components,
      },
    });
  }

  if (action === 'events') {
    const events = await listShopEvents(env.DB, guildId, shop.id);
    const lines =
      events.length === 0
        ? '_No events yet._'
        : events
            .slice(0, 10)
            .map(
              (e) =>
                `${e.is_active ? '🟢' : '⚪'} **${e.name}** — ${e.discount_percent}% off (${e.discount_target}, ${e.stack_mode})`,
            )
            .join('\n');

    const rows: Array<{ type: number; components: unknown[] }> = [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.PRIMARY,
            label: 'Create Event',
            custom_id: `sc:mgr:event_new:${shop.id}`,
          },
        ],
      },
    ];
    if (events.length > 0) {
      rows.push(
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: 3,
              custom_id: `sc:mgr:event_toggle:${shop.id}`,
              placeholder: 'Toggle event active/inactive...',
              options: events.slice(0, 25).map((e) => ({
                label: `${e.is_active ? 'Disable' : 'Enable'}: ${e.name}`.slice(0, 100),
                value: e.id,
              })),
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: 3,
              custom_id: `sc:mgr:event_edit:${shop.id}`,
              placeholder: 'Edit event...',
              options: events.slice(0, 25).map((e) => ({
                label: e.name.slice(0, 100),
                value: e.id,
              })),
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: 3,
              custom_id: `sc:mgr:event_delete:${shop.id}`,
              placeholder: 'Delete event...',
              options: events.slice(0, 25).map((e) => ({
                label: e.name.slice(0, 100),
                value: e.id,
              })),
            },
          ],
        },
      );
    }

    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: `**Events — ${shop.name}**\n${lines}`,
        flags: 1 << 6,
        components: rows,
      },
    });
  }

  if (action === 'event_edit') {
    const evId = interaction.data?.values?.[0];
    if (!evId) return ephemeralReply('No event selected.');
    const ev = await getEventById(env.DB, guildId, shop.id, evId);
    if (!ev) return ephemeralReply('Event not found.');
    return openEditEventPanel(ev);
  }

  if (action === 'event_delete') {
    const evId = interaction.data?.values?.[0];
    if (!evId) return ephemeralReply('No event selected.');
    const ev = await getEventById(env.DB, guildId, shop.id, evId);
    if (!ev) return ephemeralReply('Event not found.');
    await deleteEvent(env.DB, guildId, shop.id, evId);
    return ephemeralReply(`Deleted event **${ev.name}**.`);
  }

  if (action === 'categories') {
    const cats = await listCategories(env.DB, guildId, shop.id);
    if (cats.length === 0) return ephemeralReply('No categories yet. Use **Add Category** first.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: `**Categories — ${shop.name}**\n${cats.map((c) => `• **${c.name}**`).join('\n')}`,
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:cat_edit:${shop.id}`,
                placeholder: 'Rename category...',
                options: cats.slice(0, 25).map((c) => ({ label: c.name.slice(0, 100), value: c.id })),
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:cat_delete:${shop.id}`,
                placeholder: 'Delete empty category...',
                options: cats.slice(0, 25).map((c) => ({ label: c.name.slice(0, 100), value: c.id })),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'cat_edit') {
    const catId = interaction.data?.values?.[0];
    if (!catId) return ephemeralReply('No category selected.');
    const cat = await getCategoryById(env.DB, guildId, shop.id, catId);
    if (!cat) return ephemeralReply('Category not found.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:cat_edit:${shop.id}:${cat.id}`,
        title: 'Rename Category',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              { type: ComponentType.TEXT_INPUT, custom_id: 'name', label: 'Category Name', style: 1, required: true, value: cat.name, max_length: 80 },
            ],
          },
        ],
      },
    });
  }

  if (action === 'cat_delete') {
    const catId = interaction.data?.values?.[0];
    if (!catId) return ephemeralReply('No category selected.');
    const cat = await getCategoryById(env.DB, guildId, shop.id, catId);
    if (!cat) return ephemeralReply('Category not found.');
    const res = await deleteCategoryIfEmpty(env.DB, guildId, shop.id, catId);
    if (!res.ok) return ephemeralReply(res.reason);
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Deleted category **${cat.name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (action === 'event_new') {
    return openCreateEventPanel(shop.id, shop.default_stack_mode);
  }

  if (action === 'event_toggle') {
    const evId = interaction.data?.values?.[0];
    if (!evId) return ephemeralReply('No event selected.');
    const nowActive = await toggleEventActive(env.DB, guildId, shop.id, evId);
    return ephemeralReply(`Event is now **${nowActive ? 'active' : 'inactive'}**.`);
  }

  if (action === 'set_img') {
    const items = await listItemsByShop(env.DB, guildId, shop.id, true);
    if (items.length === 0) return ephemeralReply('No items found.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Select an item to attach an image URL or `#bot-assets` message link:',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:set_img_pick:${shop.id}`,
                placeholder: 'Choose item...',
                options: items.slice(0, 25).map((i) => ({
                  label: i.name.slice(0, 100),
                  value: i.id,
                })),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'set_img_pick') {
    const itemId = interaction.data?.values?.[0];
    if (!itemId) return ephemeralReply('No item selected.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:modal:set_img:${shop.id}:${itemId}`,
        title: 'Set Item Image',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'url',
                label: 'HTTPS Image URL or #bot-assets Message Link',
                style: 1,
                required: true,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'delete_item') {
    const [items, bundles] = await Promise.all([
      listItemsByShop(env.DB, guildId, shop.id, true),
      listBundlesByShop(env.DB, guildId, shop.id, true),
    ]);
    const options: Array<{ label: string; value: string; description: string }> = [
      ...items.map((i) => ({
        label: i.name.slice(0, 100),
        value: `item:${i.id}`,
        description: `Item • ${i.status}`,
      })),
      ...bundles.map((b) => ({
        label: `📦 ${b.name}`.slice(0, 100),
        value: `bundle:${b.id}`,
        description: `Bundle • ${b.status}`,
      })),
    ];
    if (options.length === 0) return ephemeralReply('No items or bundles found to delete.');
    const pageOpts = options.slice(0, 25);
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content:
          'Select one or more unused items or bundles to delete (entries linked to bundles or past orders will be skipped — mark them **Discontinued** instead):',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: `sc:mgr:delete_item_pick:${shop.id}`,
                placeholder: 'Choose item(s) or bundle(s) to delete...',
                min_values: 1,
                max_values: pageOpts.length,
                options: pageOpts,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'delete_item_pick') {
    const picks = interaction.data?.values ?? [];
    if (picks.length === 0) return ephemeralReply('Nothing selected.');

    const appId = interaction.application_id;
    const token = interaction.token;

    ctx.waitUntil(
      (async () => {
        const followupUrl = `https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`;
        const sendFollowup = async (content: string) => {
          await fetch(followupUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: content.slice(0, 1900) }),
          });
        };

        try {
          const deleted: string[] = [];
          const skipped: string[] = [];
          const allBundles = picks.some((p) => p.startsWith('bundle:'))
            ? await listBundlesByShop(env.DB, guildId, shop.id, true)
            : [];

          for (const picked of picks) {
            if (picked.startsWith('bundle:')) {
              const bundleId = picked.slice('bundle:'.length);
              const bundle = allBundles.find((b) => b.id === bundleId);
              if (!bundle) {
                skipped.push('Unknown bundle (not found)');
                continue;
              }
              const res = await deleteBundleIfUnused(env.DB, guildId, shop.id, bundleId);
              if (!res.ok) skipped.push(`📦 **${bundle.name}**: ${res.reason}`);
              else deleted.push(`📦 **${bundle.name}**`);
              continue;
            }

            const itemId = picked.startsWith('item:') ? picked.slice('item:'.length) : picked;
            const item = await getItemById(env.DB, guildId, shop.id, itemId);
            if (!item) {
              skipped.push('Unknown item (not found)');
              continue;
            }
            const res = await deleteItemIfUnused(env.DB, guildId, shop.id, itemId);
            if (!res.ok) skipped.push(`**${item.name}**: ${res.reason}`);
            else deleted.push(`**${item.name}**`);
          }

          if (deleted.length > 0) {
            await postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {});
          }

          const lines: string[] = [];
          if (deleted.length > 0) {
            lines.push(
              `Deleted **${deleted.length}** entr${deleted.length === 1 ? 'y' : 'ies'}: ${deleted.join(', ')}.`,
            );
            lines.push(`Synced <#${shop.catalog_channel_id}>.`);
          }
          if (skipped.length > 0) {
            lines.push(
              `\nSkipped **${skipped.length}**:\n${skipped.map((s) => `• ${s}`).join('\n')}`,
            );
          }
          await sendFollowup(lines.join('\n') || 'Nothing changed.');
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          console.error('Bulk delete failed:', detail);
          await sendFollowup(`⚠️ Bulk delete failed: \`${detail.slice(0, 300)}\``);
        }
      })(),
    );

    return jsonResponse({
      type: 5, // DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE
      data: { flags: 1 << 6 },
    });
  }

  if (action === 'import') {
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: buildImportInstructionsPayload(shop.name),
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

  return ephemeralReply(`Unknown Manage action: \`${action}\`.`);
}

export async function handleManageModal(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction) ?? 'unknown';
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId) return ephemeralReply('This modal can only be used inside a server.');

  const parts = customId.split(':');
  const modalAction = parts[2];
  const shopId = parts[3];
  const targetId = parts[4];
  if (!modalAction || !shopId) return ephemeralReply('Invalid modal submission.');

  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found in this server.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

  if (modalAction === 'add_cat') {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Category name cannot be empty.');
    const cat = await createCategory(env.DB, guildId, shop.id, name);
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Added category **${cat.name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'add_item' && targetId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Item name cannot be empty.');
    const qualityMode: QualityMode =
      getModalValue(interaction, 'quality_mode').trim().toLowerCase() === 'dual'
        ? 'dual'
        : 'single';
    const statusRaw = getModalValue(interaction, 'status').trim().toLowerCase();
    const status: CatalogStatus =
      statusRaw === 'out_of_stock' || statusRaw === 'discontinued' ? statusRaw : 'available';
    const mats = parseResourceList(getModalValue(interaction, 'mats'));
    const fees = parseResourceList(getModalValue(interaction, 'fees'));

    await createItem(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      category_id: targetId,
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

  if (modalAction === 'edit_item' && targetId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Item name cannot be empty.');
    const qualityMode: QualityMode =
      getModalValue(interaction, 'quality_mode').trim().toLowerCase() === 'dual'
        ? 'dual'
        : 'single';
    const statusRaw = getModalValue(interaction, 'status').trim().toLowerCase();
    const status: CatalogStatus =
      statusRaw === 'out_of_stock' || statusRaw === 'discontinued' ? statusRaw : 'available';
    const mats = parseResourceList(getModalValue(interaction, 'mats'));
    const fees = parseResourceList(getModalValue(interaction, 'fees'));

    await updateItem(env.DB, guildId, shop.id, targetId, {
      name,
      quality_mode: qualityMode,
      status,
      mats_prim_json: JSON.stringify(mats),
      fees_prim_json: JSON.stringify(fees),
    });
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Updated item **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'bundle' && targetId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Bundle name cannot be empty.');
    const feeRule: FeeRule =
      targetId === 'fixed' || targetId === 'percent_off' ? targetId : 'sum';

    const msg = (interaction as unknown as {
      message?: { embeds?: Array<{ fields?: Array<{ name: string; value: string }> }> };
    }).message;
    const selectedField =
      msg?.embeds?.[0]?.fields?.find((f) => f.name === 'Selected Items')?.value ?? '';
    const chosenNames = selectedField
      .split('\n')
      .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
      .filter(Boolean);

    const shopItems = await listItemsByShop(env.DB, guildId, shop.id, false);
    const itemIds = chosenNames
      .map((n) => shopItems.find((i) => i.name === n)?.id)
      .filter((id): id is string => Boolean(id));
    if (itemIds.length < 2) {
      return ephemeralReply('Could not resolve the selected items. Please try **Bundle** again.');
    }
    const firstItem = shopItems.find((i) => i.id === itemIds[0])!;

    const pctVal = parseFloat(getModalValue(interaction, 'percent_off'));
    const percentOff = Number.isFinite(pctVal) ? Math.max(0, Math.min(100, pctVal)) : null;
    let fixedFees: Record<string, number> = {};
    if (feeRule === 'fixed') {
      const feeName = getModalValue(interaction, 'fixed_fee_name').trim();
      const feeAmt = parseInt(getModalValue(interaction, 'fixed_fee_amount').trim(), 10);
      if (!feeName || !Number.isFinite(feeAmt) || feeAmt <= 0) {
        return ephemeralReply('Please enter a valid **Fee Name** and positive whole number **Amount**.');
      }
      fixedFees = { [feeName]: feeAmt };
      const extraFees = parseResourceList(getModalValue(interaction, 'fixed_fee_extra'));
      for (const [k, v] of Object.entries(extraFees)) {
        fixedFees[k] = (fixedFees[k] ?? 0) + v;
      }
    }

    await createBundleWithItems(
      env.DB,
      {
        id: crypto.randomUUID(),
        guild_id: guildId,
        shop_id: shop.id,
        category_id: firstItem.category_id,
        bundle_key: `${slugifyKey(name)}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        quality_mode: 'single',
        status: 'available',
        fee_rule: feeRule,
        fixed_fees_json: feeRule === 'fixed' ? JSON.stringify(fixedFees) : null,
        percent_off: feeRule === 'percent_off' ? percentOff : null,
        image_url: null,
        asset_channel_id: null,
        asset_message_id: null,
      },
      itemIds.map((id) => ({ itemId: id, qty: 1 })),
    );
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Created bundle **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'event_new') {
    const name = getModalValue(interaction, 'name').trim();
    const pct = parseFloat(getModalValue(interaction, 'percent'));
    if (!name || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      return ephemeralReply('Please provide a valid event name and percent (0–100).');
    }
    const targetRaw = getModalValue(interaction, 'target').trim().toLowerCase();
    const discountTarget: DiscountTarget =
      targetRaw === 'mats_only' || targetRaw === 'both' ? targetRaw : 'fees_only';
    const stackRaw = getModalValue(interaction, 'stack_mode').trim().toLowerCase();
    const stackMode: StackMode =
      stackRaw === 'multiplicative' ? 'multiplicative' : 'highest_only';

    const datesRaw = getModalValue(interaction, 'dates').trim();
    let startsAt: number | null = null;
    let endsAt: number | null = null;
    if (datesRaw) {
      const match = datesRaw.match(/(\d{4}-\d{2}-\d{2})(?:\s*(?:to|–|-)\s*(\d{4}-\d{2}-\d{2}))?/i);
      if (match) {
        const s = Date.parse(`${match[1]}T00:00:00Z`);
        if (Number.isFinite(s)) startsAt = Math.floor(s / 1000);
        if (match[2]) {
          const e = Date.parse(`${match[2]}T23:59:59Z`);
          if (Number.isFinite(e)) endsAt = Math.floor(e / 1000);
        }
      }
    }

    await createEvent(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      name,
      discount_percent: pct,
      discount_target: discountTarget,
      stack_mode: stackMode,
      scope: 'shop',
      target_ids_json: '[]',
      starts_at: startsAt,
      ends_at: endsAt,
      is_active: 1,
      created_by_id: actorId,
    });
    const dateNote =
      startsAt || endsAt
        ? `\nWindow: ${startsAt ? `<t:${startsAt}:d>` : 'now'} → ${endsAt ? `<t:${endsAt}:d>` : 'open'}`
        : '';
    return ephemeralReply(`Created active event **${name}** (${pct}% off \`${discountTarget}\`, \`${stackMode}\`).${dateNote}`);
  }

  if (modalAction === 'set_img' && targetId) {
    const raw = getModalValue(interaction, 'url').trim();
    let asset = await resolveAssetFromMessageLink(env.DISCORD_TOKEN, raw).catch(() => null);
    if (!asset) {
      const extUrl = normalizeExternalImageUrl(raw);
      if (!extUrl) {
        return ephemeralReply('Please provide a valid `https://` image URL or Discord `#bot-assets` message link.');
      }
      asset = { imageUrl: extUrl, assetChannelId: null, assetMessageId: null };
    }
    await setItemImage(
      env.DB,
      guildId,
      shop.id,
      targetId,
      asset.imageUrl,
      asset.assetChannelId,
      asset.assetMessageId,
    );
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply('Image saved to item and catalog synced.');
  }

  if (modalAction === 'edit_bundle' && targetId) {
    const bundle = await getBundleById(env.DB, guildId, shop.id, targetId);
    if (!bundle) return ephemeralReply('Bundle not found.');
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Bundle name cannot be empty.');
    const statusRaw = getModalValue(interaction, 'status').trim().toLowerCase();
    const status: CatalogStatus =
      statusRaw === 'out_of_stock' || statusRaw === 'discontinued' ? statusRaw : 'available';

    let percentOff = bundle.percent_off;
    let fixedFeesJson = bundle.fixed_fees_json;
    if (bundle.fee_rule === 'percent_off') {
      const pct = parseFloat(getModalValue(interaction, 'percent_off'));
      if (Number.isFinite(pct)) percentOff = Math.max(0, Math.min(100, pct));
    } else if (bundle.fee_rule === 'fixed') {
      const parsed = parseResourceList(getModalValue(interaction, 'fixed_fees'));
      if (Object.keys(parsed).length === 0) {
        return ephemeralReply('Please enter at least one fixed fee (name and quantity).');
      }
      fixedFeesJson = JSON.stringify(parsed);
    }

    await updateBundle(env.DB, guildId, shop.id, bundle.id, {
      name,
      status,
      fee_rule: bundle.fee_rule,
      percent_off: percentOff,
      fixed_fees_json: fixedFeesJson,
    });
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Updated bundle **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'event_edit' && targetId) {
    const ev = await getEventById(env.DB, guildId, shop.id, targetId);
    if (!ev) return ephemeralReply('Event not found.');
    const name = getModalValue(interaction, 'name').trim();
    const pct = parseFloat(getModalValue(interaction, 'percent'));
    if (!name || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      return ephemeralReply('Please provide a valid event name and percent (0–100).');
    }
    const targetRaw = getModalValue(interaction, 'target').trim().toLowerCase();
    const discountTarget: DiscountTarget =
      targetRaw === 'mats_only' || targetRaw === 'both' ? targetRaw : 'fees_only';
    const stackRaw = getModalValue(interaction, 'stack_mode').trim().toLowerCase();
    const stackMode: StackMode =
      stackRaw === 'multiplicative' ? 'multiplicative' : 'highest_only';

    const datesRaw = getModalValue(interaction, 'dates').trim();
    let startsAt: number | null = null;
    let endsAt: number | null = null;
    if (datesRaw) {
      const match = datesRaw.match(/(\d{4}-\d{2}-\d{2})(?:\s*(?:to|–|-)\s*(\d{4}-\d{2}-\d{2}))?/i);
      if (match) {
        const s = Date.parse(`${match[1]}T00:00:00Z`);
        if (Number.isFinite(s)) startsAt = Math.floor(s / 1000);
        if (match[2]) {
          const e = Date.parse(`${match[2]}T23:59:59Z`);
          if (Number.isFinite(e)) endsAt = Math.floor(e / 1000);
        }
      }
    }

    await updateEvent(env.DB, guildId, shop.id, ev.id, {
      name,
      discount_percent: pct,
      discount_target: discountTarget,
      stack_mode: stackMode,
      starts_at: startsAt,
      ends_at: endsAt,
    });
    return ephemeralReply(`Updated event **${name}** (${pct}% off \`${discountTarget}\`, \`${stackMode}\`).`);
  }

  if (modalAction === 'cat_edit' && targetId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Category name cannot be empty.');
    await updateCategoryName(env.DB, guildId, shop.id, targetId, name);
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Renamed category to **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  if (modalAction === 'bundle_fixed' && targetId) {
    const name = getModalValue(interaction, 'name').trim();
    if (!name) return ephemeralReply('Bundle name cannot be empty.');
    const curNames = targetId.split('|').filter(Boolean);
    const fixedFees: Record<string, number> = {};
    for (let i = 0; i < curNames.length; i++) {
      const amt = parseInt(getModalValue(interaction, `cur_amt_${i}`).trim(), 10);
      if (!Number.isFinite(amt) || amt <= 0) {
        return ephemeralReply(`Please enter a valid positive amount for **${curNames[i]}**.`);
      }
      fixedFees[curNames[i]] = (fixedFees[curNames[i]] ?? 0) + amt;
    }

    const msg = (interaction as unknown as {
      message?: { embeds?: Array<{ fields?: Array<{ name: string; value: string }> }> };
    }).message;
    const selectedField =
      msg?.embeds?.[0]?.fields?.find((f) => f.name === 'Selected Items')?.value ?? '';
    const chosenNames = selectedField
      .split('\n')
      .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
      .filter(Boolean);

    const shopItems = await listItemsByShop(env.DB, guildId, shop.id, false);
    const itemIds = chosenNames
      .map((n) => shopItems.find((i) => i.name === n)?.id)
      .filter((id): id is string => Boolean(id));
    if (itemIds.length < 2) {
      return ephemeralReply('Could not resolve the selected items. Please try **Bundle** again.');
    }
    const firstItem = shopItems.find((i) => i.id === itemIds[0])!;

    await createBundleWithItems(
      env.DB,
      {
        id: crypto.randomUUID(),
        guild_id: guildId,
        shop_id: shop.id,
        category_id: firstItem.category_id,
        bundle_key: `${slugifyKey(name)}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        quality_mode: 'single',
        status: 'available',
        fee_rule: 'fixed',
        fixed_fees_json: JSON.stringify(fixedFees),
        percent_off: null,
        image_url: null,
        asset_channel_id: null,
        asset_message_id: null,
      },
      itemIds.map((id) => ({ itemId: id, qty: 1 })),
    );
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return ephemeralReply(`Created bundle **${name}** and synced <#${shop.catalog_channel_id}>.`);
  }

  return ephemeralReply('Unknown Manage modal submission.');
}
