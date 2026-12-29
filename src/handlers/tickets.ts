import { type Env, nowEpoch } from '../config';
import {
  listBundleItems,
  listBundlesByShop,
  listCategories,
  listItemsByShop,
} from '../db/catalog';
import { listShopEvents, mapEventRow } from '../db/events';
import {
  addOrderItem,
  countBuyerOpenOrders,
  createOrder,
  formatOrderCode,
  getOrderById,
  listOrderItems,
  nextOrderSequence,
  type OrderItemRow,
  type OrderRow,
  removeOrderItem,
  updateOrderFields,
} from '../db/orders';
import { getShopById, type ShopRow } from '../db/shops';
import { createGuildChannel, discordFetch } from '../discord/api';
import { canManageShop, getActorId, isServerAdmin } from '../discord/permissions';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import {
  calculateOrderPricing,
  type CartLineInput,
  type PricingResult,
} from '../services/pricing';
import { addResourceMaps, parseResourceJson, type ResourceMap } from '../services/resources';
import { archiveAndCloseTicketChannel } from '../services/transcript';
import { ButtonStyle, ComponentType } from '../ui/catalog';
import { buildOrderCardPayload } from '../ui/orderCard';

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) return row.component.value ?? '';
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) return c.value ?? '';
    }
  }
  return '';
}

async function computePricingForOrder(
  db: D1Database,
  shop: ShopRow,
  order: OrderRow,
  orderItems: OrderItemRow[],
): Promise<PricingResult> {
  // If already frozen (non-draft), display the frozen snapshot.
  if (order.status !== 'draft' && order.pricing_snapshot_json) {
    try {
      return JSON.parse(order.pricing_snapshot_json) as PricingResult;
    } catch {
      // fall through to live calc
    }
  }

  const [catalogItems, events] = await Promise.all([
    listItemsByShop(db, shop.guild_id, shop.id, true),
    listShopEvents(db, shop.guild_id, shop.id),
  ]);
  const itemCatMap = new Map(catalogItems.map((i) => [i.id, i.category_id]));

  const lines: CartLineInput[] = orderItems.map((oi) => ({
    kind: oi.kind,
    refId: oi.ref_id,
    categoryId: itemCatMap.get(oi.ref_id) ?? '',
    name: oi.name_snapshot,
    quality: (oi.quality as CartLineInput['quality']) ?? 'single',
    qty: oi.qty,
    unitMats: parseResourceJson(oi.mats_snapshot_json),
    unitFees: parseResourceJson(oi.fees_snapshot_json),
  }));

  return calculateOrderPricing(
    lines,
    events.map(mapEventRow),
    shop.default_stack_mode,
    nowEpoch(),
  );
}

export async function refreshOrderCard(
  token: string,
  db: D1Database,
  shop: ShopRow,
  order: OrderRow,
): Promise<PricingResult> {
  const orderItems = await listOrderItems(db, shop.guild_id, order.id);
  const pricing = await computePricingForOrder(db, shop, order, orderItems);

  if (order.status === 'draft') {
    await updateOrderFields(db, shop.guild_id, order.id, {
      preview_pricing_hash: pricing.pricingHash,
    });
  }

  if (order.ticket_channel_id && order.order_card_message_id) {
    const payload = buildOrderCardPayload(shop, order, orderItems, pricing);
    await discordFetch(
      token,
      `/channels/${order.ticket_channel_id}/messages/${order.order_card_message_id}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ).catch((err) => console.error('Failed to refresh order card:', err));
  }
  return pricing;
}

async function pingInChannel(token: string, channelId: string, content: string) {
  await discordFetch(token, `/channels/${channelId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  }).catch((err) => console.error('Failed to post ticket message:', err));
}

function shopOwnerMention(shop: ShopRow): string {
  return shop.owner_type === 'role' ? `<@&${shop.owner_id}>` : `<@${shop.owner_id}>`;
}

export async function handleOrderButton(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId) return ephemeralReply('Server only.');

  const shopId = customId.slice('sc:order:'.length);
  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found in this server.');

  const items = await listItemsByShop(env.DB, guildId, shop.id, false);
  const hasAvailable = items.some((i) => i.status === 'available');
  if (!hasAvailable) {
    return ephemeralReply(`**${shop.name}** doesn't have any available items yet.`);
  }

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: {
      content: `Open a new **${shop.name}** order ticket?`,
      flags: 1 << 6,
      components: [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.BUTTON,
              style: ButtonStyle.SUCCESS,
              label: 'Open Ticket',
              custom_id: `sc:tk_open:${shop.id}`,
            },
            {
              type: ComponentType.BUTTON,
              style: ButtonStyle.SECONDARY,
              label: 'Cancel',
              custom_id: `sc:tk_abort:${shop.id}`,
            },
          ],
        },
      ],
    },
  });
}

export async function handleTicketOpen(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const buyerId = getActorId(interaction);
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId || !buyerId) return ephemeralReply('Server only.');

  if (customId.startsWith('sc:tk_abort:')) {
    return ephemeralReply('Cancelled opening ticket.');
  }

  const shopId = customId.slice('sc:tk_open:'.length);
  const shop = await getShopById(env.DB, guildId, shopId);
  if (!shop) return ephemeralReply('Shop not found.');

  const openCount = await countBuyerOpenOrders(env.DB, guildId, shop.id, buyerId);
  if (openCount >= shop.max_open_tickets_per_buyer) {
    return ephemeralReply(
      `You already have **${openCount}** open ticket(s) in **${shop.name}** (limit: ${shop.max_open_tickets_per_buyer}).`,
    );
  }

  const seq = await nextOrderSequence(env.DB, guildId, shop.id);
  const orderCode = formatOrderCode(shop.order_prefix, seq);
  const orderId = crypto.randomUUID();

  const VIEW = String(1n << 10n);
  const SEND = String(1n << 11n);
  const HISTORY = String(1n << 16n);
  const ALLOW_BITS = String(BigInt(VIEW) | BigInt(SEND) | BigInt(HISTORY));

  const overwritesMap = new Map<
    string,
    { id: string; type: 0 | 1; allow?: string; deny?: string }
  >();
  overwritesMap.set(guildId, { id: guildId, type: 0, deny: VIEW });
  overwritesMap.set(buyerId, { id: buyerId, type: 1, allow: ALLOW_BITS });
  overwritesMap.set(shop.owner_id, {
    id: shop.owner_id,
    type: shop.owner_type === 'role' ? 0 : 1,
    allow: ALLOW_BITS,
  });
  const botId = interaction.application_id || env.DISCORD_APPLICATION_ID;
  if (botId) {
    overwritesMap.set(botId, {
      id: botId,
      type: 1,
      allow: ALLOW_BITS,
    });
  }
  const overwrites = Array.from(overwritesMap.values());

  let ticketChannel: { id: string; name: string };
  try {
    ticketChannel = await createGuildChannel(env.DISCORD_TOKEN, guildId, {
      name: `order-${orderCode.toLowerCase()}`,
      type: 0,
      parent_id: shop.orders_category_id,
      permission_overwrites: overwrites,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('Ticket channel create failed:', detail);
    return ephemeralReply(
      'Could not create ticket channel. Please check that the bot has **Manage Channels** permission.' +
        `\nDetails: \`${detail.slice(0, 220)}\``,
    );
  }

  const order = await createOrder(env.DB, {
    id: orderId,
    guildId,
    shopId: shop.id,
    orderCode,
    buyerId,
    ticketChannelId: ticketChannel.id,
  });

  ctx.waitUntil(
    (async () => {
      const pricing = calculateOrderPricing([], [], shop.default_stack_mode, nowEpoch());
      const payload = buildOrderCardPayload(shop, order, [], pricing);
      const msg = await discordFetch<{ id: string }>(
        env.DISCORD_TOKEN,
        `/channels/${ticketChannel.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            content: `<@${buyerId}> — welcome to your **${shop.name}** ticket!`,
            ...payload,
          }),
        },
      );
      await updateOrderFields(env.DB, guildId, order.id, {
        order_card_message_id: msg.id,
        preview_pricing_hash: pricing.pricingHash,
      });
      await discordFetch(
        env.DISCORD_TOKEN,
        `/channels/${ticketChannel.id}/pins/${msg.id}`,
        { method: 'PUT' },
      ).catch(() => {});
    })(),
  );

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: {
      content: `Ticket created: <#${ticketChannel.id}> (**${orderCode}**).`,
      flags: 1 << 6,
      components: [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.BUTTON,
              style: 5, // LINK
              label: 'Go to Ticket',
              url: `https://discord.com/channels/${guildId}/${ticketChannel.id}`,
            },
          ],
        },
      ],
    },
  });
}

export async function handleTicketAction(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction);
  const customId = interaction.data?.custom_id ?? '';
  if (!guildId || !actorId) return ephemeralReply('Server only.');

  const parts = customId.split(':');
  const action = parts[2];
  const orderId = parts[3];
  if (!action || !orderId) return ephemeralReply('Invalid ticket action.');

  const order = await getOrderById(env.DB, guildId, orderId);
  if (!order) return ephemeralReply('Order not found in this server.');
  const shop = await getShopById(env.DB, guildId, order.shop_id);
  if (!shop) return ephemeralReply('Shop not found.');

  const isBuyer = actorId === order.buyer_id;
  const isOwner = canManageShop(interaction, shop);
  const isAdmin = isServerAdmin(interaction);

  if (action === 'ign') {
    if (!isBuyer && !isOwner) return ephemeralReply('Buyer or Shop Owner only.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:tk_modal:ign:${order.id}`,
        title: 'IGN & Vault #',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'ign',
                label: 'In-Game Name (IGN)',
                style: 1,
                required: true,
                value: order.ign ?? '',
              },
            ],
          },
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'vault_no',
                label: 'Vault #',
                style: 1,
                required: true,
                value: order.vault_no ?? '',
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'add_item') {
    if (!isBuyer) return ephemeralReply('Buyer only.');
    if (order.status !== 'draft') return ephemeralReply('Items can only be edited in `draft` status.');
    const existingLines = await listOrderItems(env.DB, guildId, order.id);
    if (existingLines.length >= shop.max_lines_per_ticket) {
      return ephemeralReply(
        `Ticket line limit reached (${existingLines.length}/${shop.max_lines_per_ticket}). Remove an item first.`,
      );
    }
    const [categories, items, bundles] = await Promise.all([
      listCategories(env.DB, guildId, shop.id),
      listItemsByShop(env.DB, guildId, shop.id, false),
      listBundlesByShop(env.DB, guildId, shop.id, false),
    ]);
    const bundleItems = await listBundleItems(env.DB, bundles.map((b) => b.id));
    const itemsById = new Map(items.map((i) => [i.id, i]));

    const availableBundles = bundles.filter((b) => {
      if (b.status !== 'available') return false;
      const linked = bundleItems.filter((bi) => bi.bundle_id === b.id);
      return !linked.some((bi) => {
        const target = itemsById.get(bi.item_id);
        return !target || target.status !== 'available';
      });
    });

    const catOptions: Array<{ label: string; value: string; description: string }> = [];
    for (const c of categories) {
      const count = items.filter((i) => i.category_id === c.id && i.status === 'available').length;
      if (count === 0) continue;
      catOptions.push({
        label: c.name.slice(0, 100),
        value: `cat:${c.id}`,
        description: `${count} available item${count === 1 ? '' : 's'}`,
      });
    }
    if (availableBundles.length > 0) {
      catOptions.push({
        label: '📦 Bundles',
        value: 'cat:__bundles__',
        description: `${availableBundles.length} available bundle${availableBundles.length === 1 ? '' : 's'}`,
      });
    }

    if (catOptions.length === 0) {
      return ephemeralReply('No available items or bundles in this shop.');
    }

    // Fast path: single category with no bundles and <=25 items skips straight to item picker
    if (catOptions.length === 1 && catOptions[0].value.startsWith('cat:')) {
      const onlyValue = catOptions[0].value;
      const itemOpts =
        onlyValue === 'cat:__bundles__'
          ? availableBundles.map((b) => ({
              label: `📦 ${b.name}`.slice(0, 100),
              value: `bundle:${b.id}`,
              description: 'Bundle',
            }))
          : items
              .filter(
                (i) => i.status === 'available' && i.category_id === onlyValue.slice('cat:'.length),
              )
              .map((i) => ({
                label: i.name.slice(0, 100),
                value: `item:${i.id}`,
                description: i.quality_mode === 'dual' ? 'Item (has quality)' : 'Item',
              }));

      if (itemOpts.length <= 25) {
        return jsonResponse({
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            content: 'Pick an item or bundle to add to this order:',
            flags: 1 << 6,
            components: [
              {
                type: ComponentType.ACTION_ROW,
                components: [
                  {
                    type: 3, // STRING_SELECT
                    custom_id: `sc:tk_pick_item:${order.id}`,
                    placeholder: 'Select an item or bundle...',
                    options: itemOpts,
                  },
                ],
              },
            ],
          },
        });
      }
    }

    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Step 1 of 2 — Pick a **category** (or Bundles):',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3, // STRING_SELECT
                custom_id: `sc:tk_pick_cat:${order.id}`,
                placeholder: 'Select a category...',
                options: catOptions.slice(0, 25),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'remove_item') {
    if (!isBuyer) return ephemeralReply('Buyer only.');
    if (order.status !== 'draft') return ephemeralReply('Items can only be removed in `draft` status.');
    const existingLines = await listOrderItems(env.DB, guildId, order.id);
    if (existingLines.length === 0) return ephemeralReply('Your cart is already empty.');
    return jsonResponse({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        content: 'Select an item line to remove from this order:',
        flags: 1 << 6,
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: 3, // STRING_SELECT
                custom_id: `sc:tk_rm_item:${order.id}`,
                placeholder: 'Choose item to remove...',
                options: existingLines.slice(0, 25).map((li) => ({
                  label: `${li.qty}× ${li.name_snapshot}`.slice(0, 100),
                  value: li.id,
                })),
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'place') {
    if (!isBuyer) return ephemeralReply('Buyer only.');
    if (order.status !== 'draft') return ephemeralReply('Order is already placed.');
    if (!order.ign || !order.vault_no) {
      return ephemeralReply('Please fill in **IGN & Vault** before placing the order.');
    }
    const orderItems = await listOrderItems(env.DB, guildId, order.id);
    if (orderItems.length === 0) {
      return ephemeralReply('Your cart is empty. Add at least one item first.');
    }

    const currentPricing = await computePricingForOrder(env.DB, shop, order, orderItems);
    if (
      order.preview_pricing_hash &&
      order.preview_pricing_hash !== currentPricing.pricingHash
    ) {
      await refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, order);
      return ephemeralReply(
        'Prices or active discounts changed since the last preview. The Order Card has been refreshed — please review and tap **Place Order** again.',
      );
    }

    const now = nowEpoch();
    const updated: OrderRow = {
      ...order,
      status: 'awaiting_materials',
      submitted_at: now,
      last_activity_at: now,
      pricing_snapshot_json: JSON.stringify(currentPricing),
      preview_pricing_hash: currentPricing.pricingHash,
    };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'awaiting_materials',
      submitted_at: now,
      last_activity_at: now,
      pricing_snapshot_json: updated.pricing_snapshot_json,
      preview_pricing_hash: currentPricing.pricingHash,
    });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated));
    return ephemeralReply('Order placed and pricing frozen! Please drop materials & fees in-game, then tap **Materials Submitted**.');
  }

  if (action === 'mats_sent') {
    if (!isBuyer) return ephemeralReply('Buyer only.');
    if (order.status !== 'awaiting_materials') return ephemeralReply('Invalid status for this button.');
    const now = nowEpoch();
    const updated: OrderRow = { ...order, status: 'materials_submitted', materials_submitted_at: now, last_activity_at: now };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'materials_submitted',
      materials_submitted_at: now,
      last_activity_at: now,
    });
    ctx.waitUntil(
      Promise.all([
        refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated),
        order.ticket_channel_id
          ? pingInChannel(env.DISCORD_TOKEN, order.ticket_channel_id, `${shopOwnerMention(shop)} — buyer marked materials & fees as submitted for **${order.order_code}**.`)
          : Promise.resolve(),
      ]),
    );
    return ephemeralReply('Shop Owner notified.');
  }

  if (action === 'claim') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    const updated: OrderRow = { ...order, claimed_by_id: actorId, last_activity_at: nowEpoch() };
    await updateOrderFields(env.DB, guildId, order.id, { claimed_by_id: actorId, last_activity_at: updated.last_activity_at });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated));
    return ephemeralReply(`You claimed **${order.order_code}**.`);
  }

  if (action === 'allow_edit') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    const updated: OrderRow = { ...order, status: 'draft', edit_unlocked: 1, last_activity_at: nowEpoch() };
    await updateOrderFields(env.DB, guildId, order.id, { status: 'draft', edit_unlocked: 1, last_activity_at: updated.last_activity_at });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated));
    return ephemeralReply('Order returned to `draft` with editing unlocked.');
  }

  if (action === 'mats_missing') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:tk_modal:mats_missing:${order.id}`,
        title: 'Materials Missing',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'note',
                label: 'Note for buyer (optional)',
                style: 2,
                required: false,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'ready') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    const now = nowEpoch();
    const updated: OrderRow = { ...order, status: 'ready_for_pickup', ready_at: now, last_activity_at: now };
    await updateOrderFields(env.DB, guildId, order.id, { status: 'ready_for_pickup', ready_at: now, last_activity_at: now });
    ctx.waitUntil(
      Promise.all([
        refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated),
        order.ticket_channel_id
          ? pingInChannel(env.DISCORD_TOKEN, order.ticket_channel_id, `<@${order.buyer_id}> — your order **${order.order_code}** is **ready for pickup**!`)
          : Promise.resolve(),
      ]),
    );
    return ephemeralReply('Buyer notified that order is ready.');
  }

  if (action === 'collected') {
    if (!isBuyer) return ephemeralReply('Buyer only.');
    const now = nowEpoch();
    const updated: OrderRow = { ...order, status: 'collected', picked_up_at: now, last_activity_at: now };
    await updateOrderFields(env.DB, guildId, order.id, { status: 'collected', picked_up_at: now, last_activity_at: now });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated));
    return ephemeralReply('Marked as collected! Tap **Order Complete** to finalize.');
  }

  if (action === 'override') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    if (!order.ready_at) return ephemeralReply('Order is not marked ready yet.');
    const waitSeconds = shop.override_wait_hours * 3600;
    const elapsed = nowEpoch() - order.ready_at;
    if (elapsed < waitSeconds) {
      const remaining = waitSeconds - elapsed;
      const hours = Math.floor(remaining / 3600);
      const mins = Math.floor((remaining % 3600) / 60);
      return ephemeralReply(`Override unlocks in **${hours}h ${mins}m**.`);
    }
    const now = nowEpoch();
    const reason = 'Completed via Shop Owner override after pickup wait.';
    const updated: OrderRow = {
      ...order,
      status: 'completed',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'owner_override',
      close_reason: reason,
    };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'completed',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'owner_override',
      close_reason: reason,
    });
    ctx.waitUntil(
      refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated).then(() =>
        archiveAndCloseTicketChannel(env.DISCORD_TOKEN, env.DB, shop, updated),
      ),
    );
    return ephemeralReply('Order closed via Shop Owner override. Archiving transcript to #shop-logs...');
  }

  if (action === 'complete') {
    if (!isBuyer && !isOwner) return ephemeralReply('Buyer or Shop Owner only.');
    if (order.status !== 'collected') return ephemeralReply('Order must be marked **Collected** first.');
    const now = nowEpoch();
    const reason = 'Completed and confirmed by buyer.';
    const updated: OrderRow = {
      ...order,
      status: 'completed',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'buyer_confirmed',
      close_reason: reason,
    };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'completed',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'buyer_confirmed',
      close_reason: reason,
    });
    ctx.waitUntil(
      refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated).then(() =>
        archiveAndCloseTicketChannel(env.DISCORD_TOKEN, env.DB, shop, updated),
      ),
    );
    return ephemeralReply('Order completed! Archiving transcript to #shop-logs...');
  }

  if (action === 'cancel') {
    if (!isOwner) return ephemeralReply('Shop Owner only.');
    if (order.status === 'draft' && order.draft_reminder_sent_at === null && order.edit_unlocked === 0) {
      return ephemeralReply(
        `Cancel Order is locked during \`draft\` until the **${shop.draft_reminder_hours}h** idle reminder is sent (or after editing is unlocked).`,
      );
    }
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:tk_modal:cancel:${order.id}`,
        title: 'Cancel Order',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'reason',
                label: 'Reason (optional)',
                style: 2,
                required: false,
              },
            ],
          },
        ],
      },
    });
  }

  if (action === 'admin_close') {
    if (!isAdmin) return ephemeralReply('Admins only.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:tk_modal:admin_close:${order.id}`,
        title: 'Admin Close Order',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'reason',
                label: 'Reason (required)',
                style: 2,
                required: true,
              },
            ],
          },
        ],
      },
    });
  }

  return ephemeralReply(`Unknown ticket action: \`${action}\`.`);
}

export async function handleTicketCategorySelect(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  const orderId = (interaction.data?.custom_id ?? '').slice('sc:tk_pick_cat:'.length);
  const selected = interaction.data?.values?.[0];
  if (!selected?.startsWith('cat:')) return ephemeralReply('Invalid category selection.');

  const order = await getOrderById(env.DB, guildId, orderId);
  if (!order) return ephemeralReply('Order not found.');
  const shop = await getShopById(env.DB, guildId, order.shop_id);
  if (!shop) return ephemeralReply('Shop not found.');

  const actorId = getActorId(interaction);
  if (actorId !== order.buyer_id) return ephemeralReply('Buyer only.');
  if (order.status !== 'draft') return ephemeralReply('Items can only be edited in `draft` status.');

  const catValue = selected.slice('cat:'.length);
  let options: Array<{ label: string; value: string; description: string }> = [];
  let label = 'Bundles';

  if (catValue === '__bundles__') {
    const [items, bundles] = await Promise.all([
      listItemsByShop(env.DB, guildId, shop.id, false),
      listBundlesByShop(env.DB, guildId, shop.id, false),
    ]);
    const bundleItems = await listBundleItems(env.DB, bundles.map((b) => b.id));
    const itemsById = new Map(items.map((i) => [i.id, i]));
    options = bundles
      .filter((b) => {
        if (b.status !== 'available') return false;
        const linked = bundleItems.filter((bi) => bi.bundle_id === b.id);
        return !linked.some((bi) => {
          const target = itemsById.get(bi.item_id);
          return !target || target.status !== 'available';
        });
      })
      .map((b) => ({
        label: `📦 ${b.name}`.slice(0, 100),
        value: `bundle:${b.id}`,
        description: 'Bundle',
      }));
  } else {
    const [categories, items] = await Promise.all([
      listCategories(env.DB, guildId, shop.id),
      listItemsByShop(env.DB, guildId, shop.id, false),
    ]);
    label = categories.find((c) => c.id === catValue)?.name ?? 'Category';
    options = items
      .filter((i) => i.status === 'available' && i.category_id === catValue)
      .map((i) => ({
        label: i.name.slice(0, 100),
        value: `item:${i.id}`,
        description: i.quality_mode === 'dual' ? 'Item (has quality)' : 'Item',
      }));
  }

  if (options.length === 0) {
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: {
        content: `No available items in **${label}**.`,
        components: [],
      },
    });
  }

  return jsonResponse({
    type: InteractionResponseType.UPDATE_MESSAGE,
    data: {
      content: `Step 2 of 2 — Pick from **${label}**:`,
      components: [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: 3, // STRING_SELECT
              custom_id: `sc:tk_pick_item:${order.id}`,
              placeholder: `Select from ${label}...`.slice(0, 100),
              options: options.slice(0, 25),
            },
          ],
        },
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.BUTTON,
              style: ButtonStyle.SECONDARY,
              label: '◀ Back to Categories',
              custom_id: `sc:tk:add_item:${order.id}`,
            },
          ],
        },
      ],
    },
  });
}

export async function handleTicketItemSelect(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction);
  const orderId = (interaction.data?.custom_id ?? '').slice('sc:tk_pick_item:'.length);
  const picked = interaction.data?.values?.[0];
  if (!guildId || !actorId || !orderId || !picked) return ephemeralReply('Invalid selection.');

  const order = await getOrderById(env.DB, guildId, orderId);
  if (!order || order.buyer_id !== actorId) return ephemeralReply('Buyer only.');
  const shop = await getShopById(env.DB, guildId, order.shop_id);
  if (!shop) return ephemeralReply('Shop not found.');

  const isBundle = picked.startsWith('bundle:');
  const refId = isBundle
    ? picked.slice('bundle:'.length)
    : picked.startsWith('item:')
      ? picked.slice('item:'.length)
      : picked;
  const kindCode = isBundle ? 'b' : 'i';

  return jsonResponse({
    type: InteractionResponseType.MODAL,
    data: {
      custom_id: `sc:tk_modal:add_qty:${order.id}:${kindCode}:${refId}`,
      title: 'Quantity',
      components: [
        {
          type: ComponentType.ACTION_ROW,
          components: [
            {
              type: ComponentType.TEXT_INPUT,
              custom_id: 'qty',
              label: `Quantity (1–${shop.max_qty_per_line})`,
              style: 1,
              required: true,
              value: '1',
              max_length: 4,
            },
          ],
        },
      ],
    },
  });
}

export async function handleTicketRemoveSelect(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction);
  const orderId = (interaction.data?.custom_id ?? '').slice('sc:tk_rm_item:'.length);
  const orderItemId = interaction.data?.values?.[0];
  if (!guildId || !actorId || !orderId || !orderItemId) return ephemeralReply('Invalid selection.');

  const order = await getOrderById(env.DB, guildId, orderId);
  if (!order || order.buyer_id !== actorId) return ephemeralReply('Buyer only.');
  if (order.status !== 'draft') return ephemeralReply('Items can only be removed in `draft` status.');
  const shop = await getShopById(env.DB, guildId, order.shop_id);
  if (!shop) return ephemeralReply('Shop not found.');

  await removeOrderItem(env.DB, guildId, order.id, orderItemId);
  await updateOrderFields(env.DB, guildId, order.id, { last_activity_at: nowEpoch() });
  ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, order));
  return ephemeralReply(`Removed item from **${order.order_code}** and refreshed the Order Card.`);
}

export async function handleTicketModal(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  const actorId = getActorId(interaction);
  const parts = (interaction.data?.custom_id ?? '').split(':');
  const action = parts[2];
  const orderId = parts[3];
  if (!guildId || !actorId || !action || !orderId) return ephemeralReply('Invalid modal.');

  const order = await getOrderById(env.DB, guildId, orderId);
  if (!order) return ephemeralReply('Order not found.');
  const shop = await getShopById(env.DB, guildId, order.shop_id);
  if (!shop) return ephemeralReply('Shop not found.');

  const now = nowEpoch();

  if (action === 'add_qty') {
    if (order.buyer_id !== actorId) return ephemeralReply('Buyer only.');
    if (order.status !== 'draft') return ephemeralReply('Items can only be edited in `draft` status.');
    const kindCode = parts[4];
    const refId = parts[5];
    const qty = parseInt(getModalValue(interaction, 'qty').trim(), 10);
    if (!refId || !Number.isFinite(qty) || qty < 1 || qty > shop.max_qty_per_line) {
      return ephemeralReply(`Please enter a whole number between **1** and **${shop.max_qty_per_line}**.`);
    }

    if (kindCode === 'b') {
      const [items, bundles] = await Promise.all([
        listItemsByShop(env.DB, guildId, shop.id, false),
        listBundlesByShop(env.DB, guildId, shop.id, false),
      ]);
      const bundle = bundles.find((b) => b.id === refId && b.status === 'available');
      if (!bundle) return ephemeralReply('Bundle is no longer available.');
      const linked = await listBundleItems(env.DB, [bundle.id]);
      const itemsById = new Map(items.map((i) => [i.id, i]));

      const bundleMats: ResourceMap = {};
      const summedFees: ResourceMap = {};
      for (const bi of linked) {
        const target = itemsById.get(bi.item_id);
        if (!target || target.status !== 'available') {
          return ephemeralReply('One or more items in this bundle are unavailable.');
        }
        addResourceMaps(bundleMats, parseResourceJson(target.mats_prim_json), bi.qty);
        addResourceMaps(summedFees, parseResourceJson(target.fees_prim_json), bi.qty);
      }

      let bundleFees: ResourceMap = summedFees;
      if (bundle.fee_rule === 'fixed') {
        bundleFees = parseResourceJson(bundle.fixed_fees_json);
      } else if (bundle.fee_rule === 'percent_off') {
        const pct = Math.max(0, Math.min(100, bundle.percent_off ?? 0));
        const factor = pct >= 100 ? 0 : 1 - pct / 100;
        const discounted: ResourceMap = {};
        for (const [k, v] of Object.entries(summedFees)) {
          discounted[k] = factor === 0 ? 0 : Math.max(1, Math.ceil(v * factor));
        }
        bundleFees = discounted;
      }

      await addOrderItem(env.DB, {
        order_id: order.id,
        guild_id: guildId,
        kind: 'bundle',
        ref_id: bundle.id,
        name_snapshot: bundle.name,
        quality: 'single',
        qty,
        mats_snapshot_json: JSON.stringify(bundleMats),
        fees_snapshot_json: JSON.stringify(bundleFees),
      });
      await updateOrderFields(env.DB, guildId, order.id, { last_activity_at: now });
      ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, order));
      return ephemeralReply(`Added **${qty}×** bundle **${bundle.name}** to **${order.order_code}**.`);
    }

    const items = await listItemsByShop(env.DB, guildId, shop.id, false);
    const item = items.find((i) => i.id === refId && i.status === 'available');
    if (!item) return ephemeralReply('Item is no longer available.');

    await addOrderItem(env.DB, {
      order_id: order.id,
      guild_id: guildId,
      kind: 'item',
      ref_id: item.id,
      name_snapshot: item.name,
      quality: item.quality_mode === 'dual' ? 'prim' : 'single',
      qty,
      mats_snapshot_json: item.mats_prim_json,
      fees_snapshot_json: item.fees_prim_json,
    });
    await updateOrderFields(env.DB, guildId, order.id, { last_activity_at: now });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, order));
    return ephemeralReply(`Added **${qty}× ${item.name}** to **${order.order_code}**.`);
  }

  if (action === 'ign') {
    const ign = getModalValue(interaction, 'ign').trim();
    const vaultNo = getModalValue(interaction, 'vault_no').trim();
    const updated: OrderRow = { ...order, ign, vault_no: vaultNo, last_activity_at: now };
    await updateOrderFields(env.DB, guildId, order.id, { ign, vault_no: vaultNo, last_activity_at: now });
    ctx.waitUntil(refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated));
    return ephemeralReply(`Updated IGN to **${ign}** and Vault # to **${vaultNo}**.`);
  }

  if (action === 'mats_missing') {
    if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');
    const note = getModalValue(interaction, 'note').trim();
    const updated: OrderRow = { ...order, status: 'awaiting_materials', last_activity_at: now };
    await updateOrderFields(env.DB, guildId, order.id, { status: 'awaiting_materials', last_activity_at: now });
    ctx.waitUntil(
      Promise.all([
        refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated),
        order.ticket_channel_id
          ? pingInChannel(
              env.DISCORD_TOKEN,
              order.ticket_channel_id,
              `<@${order.buyer_id}> — materials/fees are missing for **${order.order_code}**.${note ? `\nNote: ${note}` : ''}`,
            )
          : Promise.resolve(),
      ]),
    );
    return ephemeralReply('Returned order to `awaiting_materials` and pinged buyer.');
  }

  if (action === 'cancel') {
    if (!canManageShop(interaction, shop)) return ephemeralReply('Shop Owner only.');
    const reason = getModalValue(interaction, 'reason').trim() || null;
    const updated: OrderRow = { ...order, status: 'cancelled', closed_at: now, closed_by_id: actorId, close_type: 'cancelled', close_reason: reason };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'cancelled',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'cancelled',
      close_reason: reason,
    });
    ctx.waitUntil(
      refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated).then(() =>
        archiveAndCloseTicketChannel(env.DISCORD_TOKEN, env.DB, shop, updated),
      ),
    );
    return ephemeralReply('Order cancelled. Archiving transcript to #shop-logs...');
  }

  if (action === 'admin_close') {
    if (!isServerAdmin(interaction)) return ephemeralReply('Admins only.');
    const reason = getModalValue(interaction, 'reason').trim();
    if (!reason) return ephemeralReply('A reason is required for Admin Close.');
    const updated: OrderRow = { ...order, status: 'admin_closed', closed_at: now, closed_by_id: actorId, close_type: 'admin_closed', close_reason: reason };
    await updateOrderFields(env.DB, guildId, order.id, {
      status: 'admin_closed',
      closed_at: now,
      closed_by_id: actorId,
      close_type: 'admin_closed',
      close_reason: reason,
    });
    ctx.waitUntil(
      refreshOrderCard(env.DISCORD_TOKEN, env.DB, shop, updated).then(() =>
        archiveAndCloseTicketChannel(env.DISCORD_TOKEN, env.DB, shop, updated),
      ),
    );
    return ephemeralReply('Order closed by Admin. Archiving transcript to #shop-logs...');
  }

  return ephemeralReply('Unknown ticket modal.');
}
