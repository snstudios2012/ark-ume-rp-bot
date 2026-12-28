import type { Env } from '../config';
import {
  createEvent,
  type EventRow,
  getEventById,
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
import type { DiscountTarget, StackMode } from '../services/pricing';
import { ButtonStyle, ComponentType } from '../ui/catalog';

interface EventDraft {
  mode: 'create' | 'edit';
  shopId: string;
  eventId?: string;
  name: string;
  percent: number | null;
  target: DiscountTarget;
  stackMode: StackMode;
  dates: string;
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

function readMetaFromComponents(interaction: DiscordInteraction): {
  mode: 'create' | 'edit';
  shopId: string;
  eventId?: string;
} | null {
  const msg = (interaction as unknown as {
    message?: { components?: Array<{ components?: Array<{ custom_id?: string }> }> };
  }).message;
  for (const row of msg?.components ?? []) {
    for (const c of row.components ?? []) {
      const id = c.custom_id ?? '';
      if (id.startsWith('sc:ev:save:c:')) {
        return { mode: 'create', shopId: id.slice('sc:ev:save:c:'.length) };
      }
      if (id.startsWith('sc:ev:save:e:')) {
        const [, , , , shopId, eventId] = id.split(':');
        if (shopId && eventId) return { mode: 'edit', shopId, eventId };
      }
    }
  }
  return null;
}

function readEventDraft(interaction: DiscordInteraction): EventDraft | null {
  const meta = readMetaFromComponents(interaction);
  const msg = (interaction as unknown as {
    message?: { embeds?: Array<{ fields?: Array<{ name: string; value: string }> }> };
  }).message;
  const embed = msg?.embeds?.[0];
  if (!meta || !embed) return null;

  const field = (name: string) => embed.fields?.find((f) => f.name === name)?.value ?? '';
  const nameRaw = field('Event Name');
  const pctRaw = field('Discount %').replace('%', '').trim();
  const pctNum = parseFloat(pctRaw);
  const targetRaw = field('Target').toLowerCase().trim();
  const stackRaw = field('Stack Mode').toLowerCase().trim();
  const datesRaw = field('UTC Date Range').trim();

  const target: DiscountTarget =
    targetRaw.includes('mat')
      ? 'mats_only'
      : targetRaw.includes('both')
        ? 'both'
        : 'fees_only';
  const stackMode: StackMode = stackRaw.includes('mult') ? 'multiplicative' : 'highest_only';

  return {
    mode: meta.mode,
    shopId: meta.shopId,
    eventId: meta.eventId,
    name: nameRaw === '_Not set_' ? '' : nameRaw,
    percent: Number.isFinite(pctNum) ? pctNum : null,
    target,
    stackMode,
    dates: datesRaw === '_None_' ? '' : datesRaw,
  };
}

function formatTargetLabel(t: DiscountTarget): string {
  if (t === 'mats_only') return 'Materials Only';
  if (t === 'both') return 'Both';
  return 'Fees Only';
}

function formatStackLabel(s: StackMode): string {
  return s === 'multiplicative' ? 'Multiplicative' : 'Highest Only';
}

function parseDates(raw: string): { startsAt: number | null; endsAt: number | null } {
  let startsAt: number | null = null;
  let endsAt: number | null = null;
  if (!raw.trim()) return { startsAt, endsAt };
  const match = raw.match(/(\d{4}-\d{2}-\d{2})(?:\s*(?:to|–|-)\s*(\d{4}-\d{2}-\d{2}))?/i);
  if (match) {
    const s = Date.parse(`${match[1]}T00:00:00Z`);
    if (Number.isFinite(s)) startsAt = Math.floor(s / 1000);
    if (match[2]) {
      const e = Date.parse(`${match[2]}T23:59:59Z`);
      if (Number.isFinite(e)) endsAt = Math.floor(e / 1000);
    }
  }
  return { startsAt, endsAt };
}

export function buildEventPanelData(draft: EventDraft) {
  const isEdit = draft.mode === 'edit' && Boolean(draft.eventId);
  const saveId = isEdit
    ? `sc:ev:save:e:${draft.shopId}:${draft.eventId}`
    : `sc:ev:save:c:${draft.shopId}`;

  return {
    embeds: [
      {
        title: isEdit ? 'Event Builder — Edit Event' : 'Event Builder — Create Event',
        description:
          'Use the dropdowns and **Edit Details** below, then tap **Save Event**.',
        fields: [
          { name: 'Event Name', value: draft.name || '_Not set_', inline: true },
          {
            name: 'Discount %',
            value: draft.percent !== null ? `${draft.percent}%` : '_Not set_',
            inline: true,
          },
          { name: 'Target', value: formatTargetLabel(draft.target), inline: true },
          { name: 'Stack Mode', value: formatStackLabel(draft.stackMode), inline: true },
          { name: 'UTC Date Range', value: draft.dates || '_None_', inline: true },
        ],
      },
    ],
    flags: 1 << 6,
    components: [
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3,
            custom_id: 'sc:ev:target',
            placeholder: `Target: ${formatTargetLabel(draft.target)}`,
            options: [
              { label: 'Fees Only', value: 'fees_only', description: 'Discount applies to fees only' },
              { label: 'Materials Only', value: 'mats_only', description: 'Discount applies to materials only' },
              { label: 'Both', value: 'both', description: 'Discount applies to materials and fees' },
            ],
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3,
            custom_id: 'sc:ev:stack',
            placeholder: `Stack Mode: ${formatStackLabel(draft.stackMode)}`,
            options: [
              { label: 'Highest Only', value: 'highest_only', description: 'Largest single discount wins' },
              { label: 'Multiplicative', value: 'multiplicative', description: 'Discounts apply one after another' },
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
            label: 'Edit Details',
            custom_id: 'sc:ev:modal_details',
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SUCCESS,
            label: 'Save Event',
            custom_id: saveId,
          },
          {
            type: ComponentType.BUTTON,
            style: ButtonStyle.SECONDARY,
            label: 'Cancel',
            custom_id: 'sc:ev:cancel',
          },
        ],
      },
    ],
  };
}

export function openCreateEventPanel(shopId: string, defaultStackMode: StackMode): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildEventPanelData({
      mode: 'create',
      shopId,
      name: '',
      percent: null,
      target: 'fees_only',
      stackMode: defaultStackMode,
      dates: '',
    }),
  });
}

export function openEditEventPanel(ev: EventRow): Response {
  const fmtDate = (ts: number | null) =>
    ts ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
  const dates =
    ev.starts_at && ev.ends_at
      ? `${fmtDate(ev.starts_at)} to ${fmtDate(ev.ends_at)}`
      : ev.starts_at
        ? fmtDate(ev.starts_at)
        : '';
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: buildEventPanelData({
      mode: 'edit',
      shopId: ev.shop_id,
      eventId: ev.id,
      name: ev.name,
      percent: ev.discount_percent,
      target: ev.discount_target,
      stackMode: ev.stack_mode,
      dates,
    }),
  });
}

export async function handleEventPanelComponent(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction) ?? 'unknown';
  if (!guildId) return ephemeralReply('Server only.');

  const action = (interaction.data?.custom_id ?? '').slice('sc:ev:'.length);
  if (action === 'cancel') {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: { content: 'Cancelled.', embeds: [], components: [] },
    });
  }

  const draft = readEventDraft(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please open **Events** again.');
  }

  const shop = await getShopById(env.DB, guildId, draft.shopId);
  if (!shop) return ephemeralReply('Shop not found.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

  if (action === 'target') {
    const val = interaction.data?.values?.[0];
    if (val === 'fees_only' || val === 'mats_only' || val === 'both') {
      draft.target = val;
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildEventPanelData(draft),
    });
  }

  if (action === 'stack') {
    const val = interaction.data?.values?.[0];
    if (val === 'highest_only' || val === 'multiplicative') {
      draft.stackMode = val;
    }
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: buildEventPanelData(draft),
    });
  }

  if (action === 'modal_details') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:ev_modal:details',
        title: 'Event Details',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'name',
                label: 'Event Name',
                style: 1,
                required: true,
                value: draft.name,
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'percent',
                label: 'Discount Percent (0-100)',
                style: 1,
                required: true,
                value: draft.percent !== null ? String(draft.percent) : '',
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'dates',
                label: 'UTC Date Range (optional)',
                style: 1,
                required: false,
                value: draft.dates,
                placeholder: 'YYYY-MM-DD to YYYY-MM-DD',
              },
            ],
          },
        ],
      },
    });
  }

  if (action.startsWith('save')) {
    if (!draft.name.trim()) {
      return ephemeralReply('Please set an **Event Name** using **Edit Details** before saving.');
    }
    if (draft.percent === null || draft.percent < 0 || draft.percent > 100) {
      return ephemeralReply('Please set a valid **Discount %** (0–100) using **Edit Details** before saving.');
    }
    const { startsAt, endsAt } = parseDates(draft.dates);

    if (draft.mode === 'edit' && draft.eventId) {
      const existing = await getEventById(env.DB, guildId, shop.id, draft.eventId);
      if (!existing) return ephemeralReply('Event not found.');
      await updateEvent(env.DB, guildId, shop.id, draft.eventId, {
        name: draft.name.trim(),
        discount_percent: draft.percent,
        discount_target: draft.target,
        stack_mode: draft.stackMode,
        starts_at: startsAt,
        ends_at: endsAt,
      });
      return jsonResponse({
        type: InteractionResponseType.UPDATE_MESSAGE,
        data: {
          content: `Updated event **${draft.name}** (${draft.percent}% off, ${formatTargetLabel(draft.target)}, ${formatStackLabel(draft.stackMode)}).`,
          embeds: [],
          components: [],
        },
      });
    }

    await createEvent(env.DB, {
      id: crypto.randomUUID(),
      guild_id: guildId,
      shop_id: shop.id,
      name: draft.name.trim(),
      discount_percent: draft.percent,
      discount_target: draft.target,
      stack_mode: draft.stackMode,
      scope: 'shop',
      target_ids_json: '[]',
      starts_at: startsAt,
      ends_at: endsAt,
      is_active: 1,
      created_by_id: actorId,
    });
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        content: `Created active event **${draft.name}** (${draft.percent}% off, ${formatTargetLabel(draft.target)}, ${formatStackLabel(draft.stackMode)}).`,
        embeds: [],
        components: [],
      },
    });
  }

  return ephemeralReply('Unknown event panel action.');
}

export async function handleEventPanelModal(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');

  const draft = readEventDraft(interaction);
  if (!draft) {
    return ephemeralReply('This panel expired. Please open **Events** again.');
  }

  const shop = await getShopById(env.DB, guildId, draft.shopId);
  if (!shop) return ephemeralReply('Shop not found.');
  if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');

  const name = getModalValue(interaction, 'name').trim();
  const pct = parseFloat(getModalValue(interaction, 'percent').trim());
  if (!name || !Number.isFinite(pct) || pct < 0 || pct > 100) {
    return ephemeralReply('Please enter a valid event name and percent (0–100).');
  }
  draft.name = name;
  draft.percent = pct;
  draft.dates = getModalValue(interaction, 'dates').trim();

  return jsonResponse({
    type: InteractionResponseType.UPDATE_MESSAGE,
    data: buildEventPanelData(draft),
  });
}
