import { type Env, SHOP_DEFAULTS } from '../config';
import {
  createShop,
  getShopByPrefix,
  type ShopRow,
  updateShopConfig,
} from '../db/shops';
import { createGuildChannel } from '../discord/api';
import { isServerAdmin } from '../discord/permissions';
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
import type { StackMode } from '../services/pricing';
import { ButtonStyle, ComponentType } from '../ui/catalog';

interface ShopDraft {
  mode: 'create' | 'config';
  shopId?: string;
  name: string;
  prefix: string;
  ownerType: 'role' | 'player';
  ownerId: string;
  catalogChannelId: string;
  ordersCategoryId: string;
  logsChannelId: string;
  defaultStackMode: StackMode;
  maxOpenTickets: number;
  maxLines: number;
  maxQtyPerLine: number;
  overrideWaitHours: number;
  draftReminderHours: number;
  bannerUrl: string;
}

const DRAFT_PREFIX = 'SC_DRAFT:';

function emptyDraft(): ShopDraft {
  return {
    mode: 'create',
    name: '',
    prefix: '',
    ownerType: 'role',
    ownerId: '',
    catalogChannelId: '',
    ordersCategoryId: '',
    logsChannelId: '',
    defaultStackMode: SHOP_DEFAULTS.defaultStackMode,
    maxOpenTickets: SHOP_DEFAULTS.maxOpenTicketsPerBuyer,
    maxLines: SHOP_DEFAULTS.maxLinesPerTicket,
    maxQtyPerLine: SHOP_DEFAULTS.maxQtyPerLine,
    overrideWaitHours: SHOP_DEFAULTS.overrideWaitHours,
    draftReminderHours: SHOP_DEFAULTS.draftReminderHours,
    bannerUrl: '',
  };
}

function draftFromShop(shop: ShopRow): ShopDraft {
  return {
    mode: 'config',
    shopId: shop.id,
    name: shop.name,
    prefix: shop.order_prefix,
    ownerType: shop.owner_type,
    ownerId: shop.owner_id,
    catalogChannelId: shop.catalog_channel_id,
    ordersCategoryId: shop.orders_category_id,
    logsChannelId: shop.logs_channel_id,
    defaultStackMode: shop.default_stack_mode,
    maxOpenTickets: shop.max_open_tickets_per_buyer,
    maxLines: shop.max_lines_per_ticket,
    maxQtyPerLine: shop.max_qty_per_line,
    overrideWaitHours: shop.override_wait_hours,
    draftReminderHours: shop.draft_reminder_hours,
    bannerUrl: shop.banner_url ?? '',
  };
}

function encodeDraft(draft: ShopDraft): string {
  return `${DRAFT_PREFIX}${JSON.stringify(draft)}`;
}

function readDraftFromInteraction(interaction: DiscordInteraction): ShopDraft | null {
  const msg = (interaction as unknown as {
    message?: { embeds?: Array<{ footer?: { text?: string } }> };
  }).message;
  const footerText = msg?.embeds?.[0]?.footer?.text ?? '';
  if (!footerText.startsWith(DRAFT_PREFIX)) return null;
  try {
    return JSON.parse(footerText.slice(DRAFT_PREFIX.length)) as ShopDraft;
  } catch {
    return null;
  }
}

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) return row.component.value ?? '';
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) return c.value ?? '';
    }
  }
  return '';
}

function formatOwner(draft: ShopDraft): string {
  if (!draft.ownerId) return '_Not selected_';
  return draft.ownerType === 'role' ? `<@&${draft.ownerId}>` : `<@${draft.ownerId}>`;
}

export function buildShopPanelData(draft: ShopDraft) {
  const isCreate = draft.mode === 'create';
  const title = isCreate ? 'Supply Crate — Create Shop' : `Supply Crate — Configure ${draft.name}`;
  const description =
    'Use the dropdowns and buttons below to set up your shop, then tap **Save**.\n' +
    '_Leave channel dropdowns blank to auto-create them on Save._';

  const fields = [
    { name: 'Name', value: draft.name || '_Not set_', inline: true },
    { name: 'Prefix', value: draft.prefix ? `\`${draft.prefix}\`` : '_Not set_', inline: true },
    { name: 'Shop Owner', value: formatOwner(draft), inline: true },
    {
      name: 'Catalog Channel',
      value: draft.catalogChannelId ? `<#${draft.catalogChannelId}>` : '_Auto-create_',
      inline: true,
    },
    {
      name: 'Orders Category',
      value: draft.ordersCategoryId ? `<#${draft.ordersCategoryId}>` : '_Auto-create_',
      inline: true,
    },
    {
      name: 'Logs Channel',
      value: draft.logsChannelId ? `<#${draft.logsChannelId}>` : '_Auto-create_',
      inline: true,
    },
    {
      name: 'Stack Mode',
      value: `\`${draft.defaultStackMode}\``,
      inline: true,
    },
    {
      name: 'Limits',
      value: `Tickets: ${draft.maxOpenTickets} | Lines: ${draft.maxLines} | Qty: ${draft.maxQtyPerLine} | Override: ${draft.overrideWaitHours}h | Reminder: ${draft.draftReminderHours}h`,
      inline: true,
    },
    {
      name: 'Banner',
      value: draft.bannerUrl ? 'Set' : '_None_',
      inline: true,
    },
  ];

  return {
    embeds: [
      {
        title,
        description,
        fields,
        footer: { text: encodeDraft(draft) },
      },
    ],
    flags: 1 << 6,
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 7, // MENTIONABLE_SELECT (role or user)
            custom_id: 'sc:sp:owner',
            placeholder: 'Select Shop Owner (role or user)...',
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 8, // CHANNEL_SELECT
            custom_id: 'sc:sp:catalog',
            placeholder: 'Catalog channel (optional — blank auto-creates)',
            channel_types: [0],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 8, // CHANNEL_SELECT
            custom_id: 'sc:sp:category',
            placeholder: 'Orders category (optional — blank auto-creates)',
            channel_types: [4],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 8, // CHANNEL_SELECT
            custom_id: 'sc:sp:logs',
            placeholder: 'Logs channel (optional — blank auto-creates)',
            channel_types: [0],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.PRIMARY,
            label: 'Name & Prefix',
            custom_id: 'sc:sp:modal_basic',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Limits & Banner',
            custom_id: 'sc:sp:modal_limits',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SUCCESS,
            label: isCreate ? 'Save & Create' : 'Save Changes',
            custom_id: 'sc:sp:save',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Cancel',
            custom_id: 'sc:sp:cancel',
          },
        ],
      },
    ],
  };
}

export function openCreateShopPanel(): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildShopPanelData(emptyDraft()),
  });
}

export function openConfigShopPanel(shop: ShopRow): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildShopPanelData(draftFromShop(shop)),
  });
}

export async function handleShopPanelComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isServerAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const customId = interaction.data?.custom_id ?? '';
  const action = customId.slice('sc:sp:'.length);

  if (action === 'cancel') {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: { content: 'Cancelled shop setup.', embeds: [], components: [] },
    });
  }

  if (action === 'pick_config') {
    const pickedShopId = interaction.data?.values?.[0];
    if (!pickedShopId) return ephemeralReply('No shop selected.');
    const shop = await env.DB
      .prepare('SELECT * FROM shops WHERE guild_id = ? AND id = ?')
      .bind(guildId, pickedShopId)
      .first<ShopRow>();
    if (!shop) return ephemeralReply('Shop not found.');
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildShopPanelData(draftFromShop(shop)),
    });
  }

  const draft = readDraftFromInteraction(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please run `/shop create` or `/shop config` again.');
  }

  if (action === 'owner') {
    const selectedId = interaction.data?.values?.[0];
    if (selectedId) {
      const resolvedRoles = (
        interaction.data as { resolved?: { roles?: Record<string, unknown> } }
      )?.resolved?.roles;
      draft.ownerType = resolvedRoles && selectedId in resolvedRoles ? 'role' : 'player';
      draft.ownerId = selectedId;
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildShopPanelData(draft),
    });
  }

  if (action === 'catalog') {
    draft.catalogChannelId = interaction.data?.values?.[0] ?? '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildShopPanelData(draft),
    });
  }

  if (action === 'category') {
    draft.ordersCategoryId = interaction.data?.values?.[0] ?? '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildShopPanelData(draft),
    });
  }

  if (action === 'logs') {
    draft.logsChannelId = interaction.data?.values?.[0] ?? '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildShopPanelData(draft),
    });
  }

  if (action === 'modal_basic') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:sp_modal:basic',
        title: 'Shop Name & Prefix',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'name',
                label: 'Shop Name',
                style: 1,
                required: true,
                value: draft.name,
                max_length: 80,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'prefix',
                label: 'Order Prefix (unique per server, e.g. SHP)',
                style: 1,
                required: true,
                value: draft.prefix,
                max_length: 12,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'stack_mode',
                label: 'Stack Mode (highest_only or multiplicative)',
                style: 1,
                required: false,
                value: draft.defaultStackMode,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'modal_limits') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:sp_modal:limits',
        title: 'Limits & Optional Banner',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'max_tickets',
                label: 'Max open tickets per buyer',
                style: 1,
                required: false,
                value: String(draft.maxOpenTickets),
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'max_lines',
                label: 'Max lines per ticket',
                style: 1,
                required: false,
                value: String(draft.maxLines),
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'override_hours',
                label: 'Override wait hours (default 24)',
                style: 1,
                required: false,
                value: String(draft.overrideWaitHours),
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'reminder_hours',
                label: 'Draft reminder hours (default 12)',
                style: 1,
                required: false,
                value: String(draft.draftReminderHours),
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'banner_url',
                label: 'Optional Banner URL or #bot-assets link',
                style: 1,
                required: false,
                value: draft.bannerUrl,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'save') {
    if (!draft.name || !draft.prefix || !draft.ownerId) {
      return ephemeralReply(
        'Please set **Name & Prefix** and select a **Shop Owner** before saving.',
      );
    }

    if (draft.mode === 'config' && draft.shopId) {
      await updateShopConfig(env.DB, guildId, draft.shopId, {
        ownerType: draft.ownerType,
        ownerId: draft.ownerId,
        catalogChannelId: draft.catalogChannelId || undefined,
        ordersCategoryId: draft.ordersCategoryId || undefined,
        logsChannelId: draft.logsChannelId || undefined,
        defaultStackMode: draft.defaultStackMode,
        maxOpenTicketsPerBuyer: draft.maxOpenTickets,
        maxLinesPerTicket: draft.maxLines,
        maxQtyPerLine: draft.maxQtyPerLine,
        overrideWaitHours: draft.overrideWaitHours,
        draftReminderHours: draft.draftReminderHours,
        bannerUrl: draft.bannerUrl || null,
      });
      return jsonResponse({
        type: InteractionResponseType.UPDATE_MESSAGE,
        data: {
          content: `Updated configuration for **${draft.name}** (\`${draft.prefix}\`).`,
          embeds: [],
          components: [],
        },
      });
    }

    const existing = await getShopByPrefix(env.DB, guildId, draft.prefix);
    if (existing) {
      return ephemeralReply(
        `A shop with prefix \`${draft.prefix}\` already exists in this server.`,
      );
    }

    let catalogChannelId = draft.catalogChannelId;
    let ordersCategoryId = draft.ordersCategoryId;
    let logsChannelId = draft.logsChannelId;
    const slug = draft.prefix.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const createdNotes: string[] = [];

    try {
      if (!ordersCategoryId) {
        const cat = await createGuildChannel(env.DISCORD_TOKEN, guildId, {
          name: `${draft.name} Orders`,
          type: 4,
        });
        ordersCategoryId = cat.id;
        createdNotes.push(`category **${cat.name}**`);
      }
      if (!catalogChannelId) {
        const ch = await createGuildChannel(env.DISCORD_TOKEN, guildId, {
          name: `${slug}-catalog`,
          type: 0,
          parent_id: ordersCategoryId,
        });
        catalogChannelId = ch.id;
        createdNotes.push(`<#${ch.id}>`);
      }
      if (!logsChannelId) {
        const VIEW_CHANNEL = String(1n << 10n);
        const ch = await createGuildChannel(env.DISCORD_TOKEN, guildId, {
          name: `${slug}-logs`,
          type: 0,
          parent_id: ordersCategoryId,
          permission_overwrites: [{ id: guildId, type: 0, deny: VIEW_CHANNEL }],
        });
        logsChannelId = ch.id;
        createdNotes.push(`<#${ch.id}>`);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('Auto-create shop channels failed:', detail);
      return ephemeralReply(
        'Could not auto-create one or more shop channels. Ensure the bot has **Manage Channels** permission, or pick existing channels manually.' +
          `\nDetails: \`${detail.slice(0, 220)}\``,
      );
    }

    const shop = await createShop(env.DB, {
      id: crypto.randomUUID(),
      guildId,
      name: draft.name,
      orderPrefix: draft.prefix,
      ownerType: draft.ownerType,
      ownerId: draft.ownerId,
      catalogChannelId,
      ordersCategoryId,
      logsChannelId,
      defaultStackMode: draft.defaultStackMode,
      maxOpenTicketsPerBuyer: draft.maxOpenTickets,
      maxLinesPerTicket: draft.maxLines,
      maxQtyPerLine: draft.maxQtyPerLine,
      overrideWaitHours: draft.overrideWaitHours,
      draftReminderHours: draft.draftReminderHours,
      bannerUrl: draft.bannerUrl || null,
    });

    ctx.waitUntil(
      postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch((err) => {
        console.error('Failed to post initial #catalog card:', err);
      }),
    );

    const autoNote =
      createdNotes.length > 0 ? `\nAuto-created: ${createdNotes.join(', ')}.` : '';
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        content: `Created shop **${shop.name}** (\`${shop.order_prefix}\`). Posting catalog card to <#${shop.catalog_channel_id}>.${autoNote}`,
        embeds: [],
        components: [],
      },
    });
  }

  return ephemeralReply('Unknown shop panel action.');
}

export async function handleShopPanelModal(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isServerAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const draft = readDraftFromInteraction(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please run `/shop create` or `/shop config` again.');
  }

  const action = (interaction.data?.custom_id ?? '').slice('sc:sp_modal:'.length);

  if (action === 'basic') {
    draft.name = getModalValue(interaction, 'name').trim();
    draft.prefix = getModalValue(interaction, 'prefix').trim().toUpperCase();
    const stackRaw = getModalValue(interaction, 'stack_mode').trim().toLowerCase();
    draft.defaultStackMode = stackRaw === 'multiplicative' ? 'multiplicative' : 'highest_only';
  } else if (action === 'limits') {
    const parsePos = (raw: string, fallback: number) => {
      const n = parseInt(raw.trim(), 10);
      return Number.isFinite(n) && n >= 1 ? n : fallback;
    };
    draft.maxOpenTickets = parsePos(getModalValue(interaction, 'max_tickets'), draft.maxOpenTickets);
    draft.maxLines = parsePos(getModalValue(interaction, 'max_lines'), draft.maxLines);
    draft.overrideWaitHours = parsePos(
      getModalValue(interaction, 'override_hours'),
      draft.overrideWaitHours,
    );
    draft.draftReminderHours = parsePos(
      getModalValue(interaction, 'reminder_hours'),
      draft.draftReminderHours,
    );

    const rawBanner = getModalValue(interaction, 'banner_url').trim();
    if (!rawBanner || rawBanner.toLowerCase() === 'none') {
      draft.bannerUrl = '';
    } else {
      const resolved = await resolveAssetFromMessageLink(env.DISCORD_TOKEN, rawBanner).catch(
        () => null,
      );
      draft.bannerUrl = resolved?.imageUrl ?? normalizeExternalImageUrl(rawBanner) ?? '';
    }
  }

  return jsonResponse({
    type: InteractionResponseType.UPDATE_MESSAGE,
    data: buildShopPanelData(draft),
  });
}
