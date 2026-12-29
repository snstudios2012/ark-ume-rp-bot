import type { Env } from '../config';
import {
  type CatalogStatus,
  createItem,
  getItemById,
  type ItemRow,
  type QualityMode,
  slugifyKey,
  updateItem,
} from '../db/catalog';
import { listGuildCurrencies } from '../db/currencies';
import { getGuildSettings } from '../db/guildSettings';
import { getShopById } from '../db/shops';
import { fetchMessageAttachmentUrl } from '../discord/api';
import { canManageShop } from '../discord/permissions';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import {
  listChannelImagesPage,
  normalizeExternalImageUrl,
  resolveAssetFromMessageLink,
  stripCdnQueryParams,
} from '../services/assets';
import { postOrSyncCatalog } from '../services/catalogSync';
import { parseResourceJson, type ResourceMap } from '../services/resources';
import { ButtonStyle, ComponentType } from '../ui/catalog';

interface ItemDraft {
  mode: 'create' | 'edit';
  shopId: string;
  categoryId: string;
  itemId?: string;
  name: string;
  hasQuality: boolean;
  qualityLabel: string;
  status: CatalogStatus;
  mats: ResourceMap;
  fees: ResourceMap;
  imageUrl: string;
}

const ITEM_DRAFT_MARKER = 'Item Builder';

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) return row.component.value ?? '';
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) return c.value ?? '';
    }
  }
  return '';
}

function formatMap(map: ResourceMap): string {
  const entries = Object.entries(map);
  if (entries.length === 0) return '_None_';
  return entries.map(([k, v]) => `• ${v}× ${k}`).join('\n');
}

function parseMapFromField(val: string | undefined): ResourceMap {
  if (!val || val === '_None_' || val === 'None') return {};
  const out: ResourceMap = {};
  for (const raw of val.split('\n')) {
    const line = raw.replace(/^[•\-*]\s*/, '').trim();
    const m = line.match(/^(\d+)\s*[×xX]\s*(.+)$/);
    if (m) {
      const qty = parseInt(m[1], 10);
      const name = m[2].trim();
      if (name && qty > 0) out[name] = qty;
    }
  }
  return out;
}

function readMetaFromComponents(interaction: DiscordInteraction): {
  mode: 'create' | 'edit';
  shopId: string;
  categoryId: string;
  itemId?: string;
} | null {
  const msg = (interaction as unknown as {
    message?: { components?: Array<{ components?: Array<{ custom_id?: string }> }> };
  }).message;
  for (const row of msg?.components ?? []) {
    for (const c of row.components ?? []) {
      const id = c.custom_id ?? '';
      if (id.startsWith('sc:ip:save:c:')) {
        const [, , , , shopId, categoryId] = id.split(':');
        if (shopId && categoryId) return { mode: 'create', shopId, categoryId };
      }
      if (id.startsWith('sc:ip:save:e:')) {
        const [, , , , shopId, itemId] = id.split(':');
        if (shopId && itemId) return { mode: 'edit', shopId, categoryId: '', itemId };
      }
    }
  }
  return null;
}

function readItemDraft(interaction: DiscordInteraction): ItemDraft | null {
  const msg = (interaction as unknown as {
    message?: { embeds?: Array<{ fields?: Array<{ name: string; value: string }> }> };
  }).message;
  const embed = msg?.embeds?.[0];
  const meta = readMetaFromComponents(interaction);
  if (!embed || !meta) return null;

  const field = (name: string) => embed.fields?.find((f) => f.name === name)?.value ?? '';
  const nameVal = field('Item Name');
  const qualityVal = field('Quality');
  const statusVal = field('Status').toLowerCase().trim();

  const status: CatalogStatus =
    statusVal === 'out_of_stock' || statusVal === 'discontinued' ? statusVal : 'available';
  const hasQuality = qualityVal !== 'No' && qualityVal !== '_None_' && qualityVal !== '';
  const qualityLabel = hasQuality && qualityVal !== 'Yes' ? qualityVal : '';

  const thumbnailUrl = (
    embed as { thumbnail?: { url?: string } }
  ).thumbnail?.url ?? '';

  return {
    mode: meta.mode,
    shopId: meta.shopId,
    categoryId: meta.categoryId,
    itemId: meta.itemId,
    name: nameVal === '_Not set_' ? '' : nameVal,
    hasQuality,
    qualityLabel,
    status,
    mats: parseMapFromField(field('Materials')),
    fees: parseMapFromField(field('Fees')),
    imageUrl: thumbnailUrl,
  };
}

export function buildItemPanelData(draft: ItemDraft) {
  const saveCustomId =
    draft.mode === 'edit' && draft.itemId
      ? `sc:ip:save:e:${draft.shopId}:${draft.itemId}`
      : `sc:ip:save:c:${draft.shopId}:${draft.categoryId}`;

  const qualityDisplay = draft.hasQuality
    ? draft.qualityLabel || 'Yes'
    : 'No';

  return {
    embeds: [
      {
        title: `${ITEM_DRAFT_MARKER} — ${draft.mode === 'edit' ? 'Edit Item' : 'Add Item'}`,
        description:
          'Use the dropdowns and buttons below to configure this item, then tap **Save Item**.',
        ...(draft.imageUrl ? { thumbnail: { url: draft.imageUrl } } : {}),
        fields: [
          { name: 'Item Name', value: draft.name || '_Not set_', inline: true },
          { name: 'Quality', value: qualityDisplay, inline: true },
          { name: 'Status', value: draft.status, inline: true },
          { name: 'Materials', value: formatMap(draft.mats).slice(0, 1024), inline: true },
          { name: 'Fees', value: formatMap(draft.fees).slice(0, 1024), inline: true },
        ],
      },
    ],
    flags: 1 << 6,
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3, // STRING_SELECT
            custom_id: 'sc:ip:quality',
            placeholder: `Quality: ${draft.hasQuality ? 'Yes' : 'No'} (change...)`,
            options: [
              { label: 'No quality', value: 'no', description: 'Standard item' },
              { label: 'Yes — has quality', value: 'yes', description: 'Enter quality name or number' },
            ],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3, // STRING_SELECT
            custom_id: 'sc:ip:status',
            placeholder: `Status: ${draft.status} (change...)`,
            options: [
              { label: 'Available', value: 'available', description: 'Shown and orderable' },
              { label: 'Out of Stock', value: 'out_of_stock', description: 'Shown with label, blocked' },
              { label: 'Discontinued', value: 'discontinued', description: 'Hidden, kept for history' },
            ],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.PRIMARY,
            label: 'Edit Name',
            custom_id: 'sc:ip:modal_name',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: '+ Add Material',
            custom_id: 'sc:ip:modal_mat',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: '+ Add Fee',
            custom_id: 'sc:ip:modal_fee',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Edit Mat / Fee',
            custom_id: 'sc:ip:edit_entry',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Remove Mat / Fee',
            custom_id: 'sc:ip:remove',
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SUCCESS,
            label: 'Save Item',
            custom_id: saveCustomId,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Cancel',
            custom_id: 'sc:ip:cancel',
          },
        ],
      },
    ],
  };
}

export function openAddItemPanel(shopId: string, categoryId: string): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildItemPanelData({
      mode: 'create',
      shopId,
      categoryId,
      name: '',
      hasQuality: false,
      qualityLabel: '',
      status: 'available',
      mats: {},
      fees: {},
      imageUrl: '',
    }),
  });
}

export function openEditItemPanel(item: ItemRow): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildItemPanelData({
      mode: 'edit',
      shopId: item.shop_id,
      categoryId: item.category_id,
      itemId: item.id,
      name: item.name,
      hasQuality: item.quality_mode === 'dual',
      qualityLabel: item.quality_label ?? (item.quality_mode === 'dual' ? 'Yes' : ''),
      status: item.status,
      mats: parseResourceJson(item.mats_prim_json),
      fees: parseResourceJson(item.fees_prim_json),
      imageUrl: item.image_url ?? '',
    }),
  });
}

export async function handleItemPanelComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');

  const action = (interaction.data?.custom_id ?? '').slice('sc:ip:'.length);
  if (action === 'cancel') {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: { content: 'Cancelled.', embeds: [], components: [] },
    });
  }

  const draft = readItemDraft(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please open **Add Item** or **Edit Item** again.');
  }

  const shop = await getShopById(env.DB, guildId, draft.shopId);
  if (!shop) return ephemeralReply('Shop not found.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

  if (action === 'quality') {
    const val = interaction.data?.values?.[0];
    if (val === 'yes') {
      draft.hasQuality = true;
      return jsonResponse({
        type: InteractionResponseType.MODAL,
        data: {
          custom_id: 'sc:ip_modal:quality',
          title: 'Quality Name / Number',
          components: [
            {
              type: ComponentType.ACTION_ROW,
              components: [
                {
                  type: ComponentType.TEXT_INPUT,
                  custom_id: 'quality_label',
                  label: 'Quality name or number',
                  style: 1,
                  required: true,
                  value: draft.qualityLabel,
                  max_length: 40,
                },
              ],
            },
          ],
        },
      });
    }
    draft.hasQuality = false;
    draft.qualityLabel = '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action === 'status') {
    const val = interaction.data?.values?.[0];
    if (val === 'available' || val === 'out_of_stock' || val === 'discontinued') {
      draft.status = val;
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action === 'modal_name') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:ip_modal:name',
        title: 'Item Name',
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
                value: draft.name,
                max_length: 80,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'modal_fee') {
    const currencies = await listGuildCurrencies(env.DB, guildId);
    if (currencies.length > 0) {
      const panel = buildItemPanelData(draft);
      return jsonResponse({
        type: InteractionResponseType.UPDATE_MESSAGE,
        data: {
          ...panel,
          components: [
            {
              type: ComponentType.ACTION_ROW,
              components: [
                {
                  type: 3,
                  custom_id: 'sc:ip:fee_currency_pick',
                  placeholder: 'Select server currency...',
                  options: currencies.slice(0, 25).map((c) => ({
                    label: c.slice(0, 100),
                    value: c.slice(0, 100),
                  })),
                },
              ],
            },
            ...panel.components.slice(1),
          ],
        },
      });
    }
  }

  if (action === 'fee_currency_pick') {
    const currencyName = interaction.data?.values?.[0];
    if (!currencyName) return ephemeralReply('No currency selected.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:ip_modal:add_fee_amt:${currencyName}`.slice(0, 100),
        title: `Fee: ${currencyName}`.slice(0, 45),
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'entry_qty',
                label: 'Amount',
                style: 1,
                required: true,
                max_length: 12,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'modal_mat' || action === 'modal_fee') {
    const isMat = action === 'modal_mat';
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: isMat ? 'sc:ip_modal:add_mat' : 'sc:ip_modal:add_fee',
        title: isMat ? 'Add Material' : 'Add Fee',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'entry_name',
                label: isMat ? 'Material Name' : 'Fee Name',
                style: 1,
                required: true,
                max_length: 60,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'entry_qty',
                label: 'Quantity',
                style: 1,
                required: true,
                max_length: 12,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'remove') {
    const options: Array<{ label: string; value: string }> = [];
    for (const [k, v] of Object.entries(draft.mats)) {
      options.push({ label: `Mat: ${v}× ${k}`.slice(0, 100), value: `mat:${k}`.slice(0, 100) });
    }
    for (const [k, v] of Object.entries(draft.fees)) {
      options.push({ label: `Fee: ${v}× ${k}`.slice(0, 100), value: `fee:${k}`.slice(0, 100) });
    }
    if (options.length === 0) {
      return ephemeralReply('No materials or fees to remove.');
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        ...buildItemPanelData(draft),
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: 'sc:ip:remove_pick',
                placeholder: 'Select material or fee to remove...',
                options: options.slice(0, 25),
              },
            ],
          },
          ...buildItemPanelData(draft).components.slice(1),
        ],
      },
    });
  }

  if (action === 'remove_pick') {
    const picked = interaction.data?.values?.[0] ?? '';
    if (picked.startsWith('mat:')) {
      delete draft.mats[picked.slice(4)];
    } else if (picked.startsWith('fee:')) {
      delete draft.fees[picked.slice(4)];
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action === 'edit_entry') {
    const options: Array<{ label: string; value: string }> = [];
    for (const [k, v] of Object.entries(draft.mats)) {
      options.push({ label: `Mat: ${v}× ${k}`.slice(0, 100), value: `mat:${k}`.slice(0, 100) });
    }
    for (const [k, v] of Object.entries(draft.fees)) {
      options.push({ label: `Fee: ${v}× ${k}`.slice(0, 100), value: `fee:${k}`.slice(0, 100) });
    }
    if (options.length === 0) {
      return ephemeralReply('No materials or fees to edit.');
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        ...buildItemPanelData(draft),
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3,
                custom_id: 'sc:ip:edit_entry_pick',
                placeholder: 'Select material or fee to edit...',
                options: options.slice(0, 25),
              },
            ],
          },
          ...buildItemPanelData(draft).components.slice(1),
        ],
      },
    });
  }

  if (action === 'edit_entry_pick') {
    const picked = interaction.data?.values?.[0] ?? '';
    const isMat = picked.startsWith('mat:');
    const oldName = picked.slice(4);
    const oldQty = isMat ? draft.mats[oldName] : draft.fees[oldName];
    if (!oldName || !oldQty) {
      return ephemeralReply('Could not find that entry.');
    }
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:ip_modal:edit_entry:${isMat ? 'mat' : 'fee'}:${oldName}`.slice(0, 100),
        title: isMat ? 'Edit Material' : 'Edit Fee',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'entry_name',
                label: isMat ? 'Material Name' : 'Fee Name',
                style: 1,
                required: true,
                value: oldName,
                max_length: 60,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'entry_qty',
                label: 'Quantity',
                style: 1,
                required: true,
                value: String(oldQty),
                max_length: 12,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'modal_img' || action.startsWith('img_page:')) {
    const guildSettings = await getGuildSettings(env.DB, guildId);
    const assetsChannelId = shop.assets_channel_id ?? guildSettings?.assets_channel_id ?? null;
    const beforeId = action.startsWith('img_page:') ? action.slice('img_page:'.length) : undefined;

    if (!assetsChannelId) {
      return jsonResponse({
        type: InteractionResponseType.MODAL,
        data: {
          custom_id: 'sc:ip_modal:img',
          title: 'Set Item Image (Optional)',
          components: [
            {
              type: ComponentType.ACTION_ROW,
              components: [
                {
                  type: ComponentType.TEXT_INPUT,
                  custom_id: 'img_url',
                  label: 'Image URL (https://)',
                  style: 1,
                  required: true,
                  value: draft.imageUrl,
                  placeholder: 'Paste https:// image URL',
                },
              ],
            },
          ],
        },
      });
    }

    const { images, nextBeforeId } = await listChannelImagesPage(
      env.DISCORD_TOKEN,
      assetsChannelId,
      beforeId,
    );

    const panel = buildItemPanelData(draft);
    const pickerRows: Array<{ type: number; components: unknown[] }> = [];
    if (images.length > 0) {
      pickerRows.push({
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3,
            custom_id: 'sc:ip:img_pick',
            placeholder: 'Pick an image from assets channel...',
            options: images.map((img) => ({
              label: img.label,
              value: `${assetsChannelId}:${img.messageId}`,
            })),
          },
        ],
      });
    }
    pickerRows.push({
      type: ComponentType.ACTION_ROW,
      components: [
        ...(nextBeforeId
          ? [
              {
                type: ComponentType.BUTTON,
                style: ButtonStyle.SECONDARY,
                label: 'Older Images ▶',
                custom_id: `sc:ip:img_page:${nextBeforeId}`,
              },
            ]
          : []),
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Paste URL',
          custom_id: 'sc:ip:img_url_modal',
        },
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.SECONDARY,
          label: 'Back',
          custom_id: 'sc:ip:img_back',
        },
      ],
    });
    // Keep Save button row hidden in picker, put meta in a tiny Save button row
    const saveRow = panel.components[panel.components.length - 1];
    const embedNote =
      images.length === 0
        ? `No images found in <#${assetsChannelId}> yet (check that the bot has **Read Message History** and upload an image there, or tap **Paste URL**).`
        : `Pick an image from <#${assetsChannelId}> below, or tap **Paste URL**.`;
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        ...panel,
        embeds: [
          {
            ...panel.embeds[0],
            description: embedNote,
          },
        ],
        components: [...pickerRows, saveRow],
      },
    });
  }

  if (action === 'img_back') {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action === 'img_pick') {
    const picked = interaction.data?.values?.[0] ?? '';
    const [chId, msgId] = picked.split(':');
    if (chId && msgId) {
      const rawUrl = await fetchMessageAttachmentUrl(env.DISCORD_TOKEN, chId, msgId).catch(() => null);
      if (rawUrl) {
        draft.imageUrl = stripCdnQueryParams(rawUrl);
      }
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action === 'img_url_modal') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:ip_modal:img',
        title: 'Set Item Image URL',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'img_url',
                label: 'Image URL (https://)',
                style: 1,
                required: true,
                value: draft.imageUrl,
                placeholder: 'Paste https:// image URL',
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'rm_img') {
    draft.imageUrl = '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildItemPanelData(draft),
    });
  }

  if (action.startsWith('save')) {
    if (!draft.name.trim()) {
      return ephemeralReply('Please set an **Item Name** before saving (or tap **Cancel**).');
    }
    if (Object.keys(draft.mats).length === 0) {
      return ephemeralReply('Please add at least one **Material** before saving (or tap **Cancel**).');
    }
    if (Object.keys(draft.fees).length === 0) {
      return ephemeralReply('Please add at least one **Fee** before saving (or tap **Cancel**).');
    }
    const qualityMode: QualityMode = draft.hasQuality ? 'dual' : 'single';
    const qualityLabel =
      draft.hasQuality && draft.qualityLabel && draft.qualityLabel !== 'Yes'
        ? draft.qualityLabel.trim()
        : null;
    if (draft.mode === 'edit' && draft.itemId) {
      const existing = await getItemById(env.DB, guildId, shop.id, draft.itemId);
      if (!existing) return ephemeralReply('Item not found.');
      await updateItem(env.DB, guildId, shop.id, draft.itemId, {
        name: draft.name.trim(),
        quality_mode: qualityMode,
        quality_label: qualityLabel,
        status: draft.status,
        mats_prim_json: JSON.stringify(draft.mats),
        fees_prim_json: JSON.stringify(draft.fees),
        image_url: draft.imageUrl || null,
      });
      ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
      return jsonResponse({
        type: InteractionResponseType.UPDATE_MESSAGE,
        data: {
          content: `Updated **${draft.name}** and synced <#${shop.catalog_channel_id}>.`,
          embeds: [],
          components: [],
        },
      });
    }

    await createItem(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      category_id: draft.categoryId,
      item_key: `${slugifyKey(draft.name)}_${Math.random().toString(36).slice(2, 6)}`,
      name: draft.name.trim(),
      quality_mode: qualityMode,
      quality_label: qualityLabel,
      status: draft.status,
      mats_prim_json: JSON.stringify(draft.mats),
      fees_prim_json: JSON.stringify(draft.fees),
      mats_hq_json: null,
      fees_hq_json: null,
      image_url: draft.imageUrl || null,
      asset_channel_id: null,
      asset_message_id: null,
      stock_qty: null,
    });
    ctx.waitUntil(postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch(() => {}));
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        content: `Added **${draft.name}** and synced <#${shop.catalog_channel_id}>.`,
        embeds: [],
        components: [],
      },
    });
  }

  return ephemeralReply('Unknown item panel action.');
}

export async function handleItemPanelModal(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');

  const draft = readItemDraft(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please open **Add Item** or **Edit Item** again.');
  }

  const shop = await getShopById(env.DB, guildId, draft.shopId);
  if (!shop) return ephemeralReply('Shop not found.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

  const action = (interaction.data?.custom_id ?? '').slice('sc:ip_modal:'.length);
  if (action === 'name') {
    draft.name = getModalValue(interaction, 'name').trim();
  } else if (action === 'quality') {
    draft.hasQuality = true;
    draft.qualityLabel = getModalValue(interaction, 'quality_label').trim();
  } else if (action === 'img') {
    const raw = getModalValue(interaction, 'img_url').trim();
    const resolved = await resolveAssetFromMessageLink(env.DISCORD_TOKEN, raw).catch(() => null);
    const extUrl = resolved?.imageUrl ?? normalizeExternalImageUrl(raw);
    if (!extUrl) {
      return ephemeralReply('Please enter a valid `https://` image URL or Discord `#bot-assets` message link.');
    }
    draft.imageUrl = extUrl;
  } else if (action.startsWith('add_fee_amt:')) {
    const currencyName = action.slice('add_fee_amt:'.length).trim();
    const qty = parseInt(getModalValue(interaction, 'entry_qty').trim(), 10);
    if (!currencyName || !Number.isFinite(qty) || qty <= 0) {
      return ephemeralReply('Please enter a valid positive whole number amount.');
    }
    draft.fees[currencyName] = (draft.fees[currencyName] ?? 0) + qty;
  } else if (action === 'add_mat' || action === 'add_fee') {
    const entryName = getModalValue(interaction, 'entry_name').trim();
    const qty = parseInt(getModalValue(interaction, 'entry_qty').trim(), 10);
    if (!entryName || !Number.isFinite(qty) || qty <= 0) {
      return ephemeralReply('Please enter a valid name and positive whole number quantity.');
    }
    const target = action === 'add_mat' ? draft.mats : draft.fees;
    target[entryName] = (target[entryName] ?? 0) + qty;
  } else if (action.startsWith('edit_entry:')) {
    const parts = action.split(':');
    const kind = parts[1];
    const oldName = parts.slice(2).join(':');
    const entryName = getModalValue(interaction, 'entry_name').trim();
    const qty = parseInt(getModalValue(interaction, 'entry_qty').trim(), 10);
    if (!entryName || !Number.isFinite(qty) || qty <= 0) {
      return ephemeralReply('Please enter a valid name and positive whole number quantity.');
    }
    const target = kind === 'mat' ? draft.mats : draft.fees;
    if (oldName && oldName !== entryName) {
      delete target[oldName];
    }
    target[entryName] = qty;
  }

  return jsonResponse({
    type: InteractionResponseType.UPDATE_MESSAGE,
    data: buildItemPanelData(draft),
  });
}
