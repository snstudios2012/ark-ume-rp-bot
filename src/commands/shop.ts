import type { Env } from '../config';
import {
  createShop,
  getShopByPrefix,
  listShopsByGuild,
  updateShopConfig,
} from '../db/shops';
import { createGuildChannel } from '../discord/api';
import { getActorId, isServerAdmin } from '../discord/permissions';
import {
  type DiscordCommandOption,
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
import {
  buildImportInstructionsPayload,
  createImportDraftPreview,
} from '../handlers/importPanel';
import { openConfigShopPanel, openCreateShopPanel } from './shopPanel';

function getOption(options: DiscordCommandOption[] | undefined, name: string) {
  return options?.find((o) => o.name === name)?.value;
}

export async function handleShopCommand(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) {
    return ephemeralReply('This command can only be used inside a server.');
  }
  if (!isServerAdmin(interaction)) {
    return ephemeralReply('Admins or Server Managers only.');
  }

  const sub = interaction.data?.options?.[0];
  if (!sub) {
    return ephemeralReply('Please specify `/shop create` or `/shop config`.');
  }

  const opts = sub.options;

  if (sub.name === 'create') {
    const name = String(getOption(opts, 'name') ?? '').trim();
    const prefix = String(getOption(opts, 'prefix') ?? '').trim().toUpperCase();
    const ownerId = String(getOption(opts, 'owner') ?? '').trim();
    let catalogChannelId = String(getOption(opts, 'catalog_channel') ?? '').trim();
    let ordersCategoryId = String(getOption(opts, 'orders_category') ?? '').trim();
    let logsChannelId = String(getOption(opts, 'logs_channel') ?? '').trim();

    if (!name || !prefix || !ownerId) {
      return openCreateShopPanel();
    }

    const existing = await getShopByPrefix(env.DB, guildId, prefix);
    if (existing) {
      return ephemeralReply(`A shop with prefix \`${prefix}\` already exists in this server.`);
    }

    const slug = prefix.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const createdNotes: string[] = [];

    try {
      if (!ordersCategoryId) {
        const cat = await createGuildChannel(env.DISCORD_TOKEN, guildId, {
          name: `${name} Orders`,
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
          permission_overwrites: [
            { id: guildId, type: 0, deny: VIEW_CHANNEL }, // @everyone denied
          ],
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

    const resolvedRoles = (interaction.data as { resolved?: { roles?: Record<string, unknown> } })?.resolved?.roles;
    const ownerType: 'role' | 'player' =
      resolvedRoles && ownerId in resolvedRoles ? 'role' : 'player';

    const defaultStackModeRaw = getOption(opts, 'default_stack_mode');
    const defaultStackMode: StackMode =
      defaultStackModeRaw === 'multiplicative' ? 'multiplicative' : 'highest_only';

    const rawBanner = String(getOption(opts, 'banner_url') ?? '').trim();
    let bannerUrl: string | null = null;
    if (rawBanner && rawBanner.toLowerCase() !== 'none') {
      const resolved = await resolveAssetFromMessageLink(env.DISCORD_TOKEN, rawBanner).catch(() => null);
      bannerUrl = resolved?.imageUrl ?? normalizeExternalImageUrl(rawBanner);
    }

    const shop = await createShop(env.DB, {
      id: crypto.randomUUID(),
      guildId,
      name,
      orderPrefix: prefix,
      ownerType,
      ownerId,
      catalogChannelId,
      ordersCategoryId,
      logsChannelId,
      defaultStackMode,
      bannerUrl,
      maxOpenTicketsPerBuyer: typeof getOption(opts, 'max_open_tickets') === 'number'
        ? (getOption(opts, 'max_open_tickets') as number)
        : undefined,
      maxLinesPerTicket: typeof getOption(opts, 'max_lines') === 'number'
        ? (getOption(opts, 'max_lines') as number)
        : undefined,
      maxQtyPerLine: typeof getOption(opts, 'max_qty_per_line') === 'number'
        ? (getOption(opts, 'max_qty_per_line') as number)
        : undefined,
      overrideWaitHours: typeof getOption(opts, 'override_wait_hours') === 'number'
        ? (getOption(opts, 'override_wait_hours') as number)
        : undefined,
      draftReminderHours: typeof getOption(opts, 'draft_reminder_hours') === 'number'
        ? (getOption(opts, 'draft_reminder_hours') as number)
        : undefined,
    });

    ctx.waitUntil(
      postOrSyncCatalog(env.DISCORD_TOKEN, env.DB, shop).catch((err) => {
        console.error('Failed to post initial #catalog card:', err);
      }),
    );

    const autoCreatedSuffix =
      createdNotes.length > 0 ? `\nAuto-created: ${createdNotes.join(', ')}.` : '';
    return ephemeralReply(
      `Created shop **${shop.name}** (\`${shop.order_prefix}\`). Posting empty catalog card to <#${shop.catalog_channel_id}>.${autoCreatedSuffix}`,
    );
  }

  if (sub.name === 'config') {
    const prefix = String(getOption(opts, 'prefix') ?? '').trim().toUpperCase();
    if (!prefix) {
      const shops = await listShopsByGuild(env.DB, guildId);
      if (shops.length === 0) {
        return ephemeralReply('No shops exist in this server yet. Run `/shop create` first.');
      }
      if (shops.length === 1) {
        return openConfigShopPanel(shops[0]);
      }
      return new Response(
        JSON.stringify({
          type: 4,
          data: {
            content: 'Select a shop to configure:',
            flags: 1 << 6,
            components: [
              {
                type: 1,
                components: [
                  {
                    type: 3,
                    custom_id: 'sc:sp:pick_config',
                    placeholder: 'Choose shop...',
                    options: shops.slice(0, 25).map((s) => ({
                      label: `${s.name} (${s.order_prefix})`.slice(0, 100),
                      value: s.id,
                    })),
                  },
                ],
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    const shop = await getShopByPrefix(env.DB, guildId, prefix);
    if (!shop) {
      return ephemeralReply(`No shop found with prefix \`${prefix}\` in this server.`);
    }
    if (!opts || opts.length <= 1) {
      return openConfigShopPanel(shop);
    }

    const patch: Parameters<typeof updateShopConfig>[3] = {};
    const ownerVal = getOption(opts, 'owner');
    if (typeof ownerVal === 'string' && ownerVal) {
      const resolvedRoles = (interaction.data as { resolved?: { roles?: Record<string, unknown> } })?.resolved?.roles;
      patch.ownerType = resolvedRoles && ownerVal in resolvedRoles ? 'role' : 'player';
      patch.ownerId = ownerVal;
    }
    const catalogVal = getOption(opts, 'catalog_channel');
    if (typeof catalogVal === 'string') patch.catalogChannelId = catalogVal;
    const categoryVal = getOption(opts, 'orders_category');
    if (typeof categoryVal === 'string') patch.ordersCategoryId = categoryVal;
    const logsVal = getOption(opts, 'logs_channel');
    if (typeof logsVal === 'string') patch.logsChannelId = logsVal;
    const stackVal = getOption(opts, 'default_stack_mode');
    if (stackVal === 'highest_only' || stackVal === 'multiplicative') {
      patch.defaultStackMode = stackVal;
    }
    const maxTickets = getOption(opts, 'max_open_tickets');
    if (typeof maxTickets === 'number') patch.maxOpenTicketsPerBuyer = maxTickets;
    const maxLines = getOption(opts, 'max_lines');
    if (typeof maxLines === 'number') patch.maxLinesPerTicket = maxLines;
    const maxQty = getOption(opts, 'max_qty_per_line');
    if (typeof maxQty === 'number') patch.maxQtyPerLine = maxQty;
    const overrideWait = getOption(opts, 'override_wait_hours');
    if (typeof overrideWait === 'number') patch.overrideWaitHours = overrideWait;
    const draftReminder = getOption(opts, 'draft_reminder_hours');
    if (typeof draftReminder === 'number') patch.draftReminderHours = draftReminder;
    const rawBanner = getOption(opts, 'banner_url');
    if (typeof rawBanner === 'string') {
      const trimmed = rawBanner.trim();
      if (!trimmed || trimmed.toLowerCase() === 'none') {
        patch.bannerUrl = null;
      } else {
        const resolved = await resolveAssetFromMessageLink(env.DISCORD_TOKEN, trimmed).catch(() => null);
        patch.bannerUrl = resolved?.imageUrl ?? normalizeExternalImageUrl(trimmed);
      }
    }

    await updateShopConfig(env.DB, guildId, shop.id, patch);
    return ephemeralReply(`Updated configuration for **${shop.name}** (\`${shop.order_prefix}\`).`);
  }

  if (sub.name === 'import') {
    const fileId = getOption(opts, 'file');
    const prefix = String(getOption(opts, 'prefix') ?? '').trim().toUpperCase();

    const shops = await listShopsByGuild(env.DB, guildId);
    const shop = prefix
      ? shops.find((s) => s.order_prefix.toUpperCase() === prefix)
      : shops.length === 1
        ? shops[0]
        : null;

    if (!fileId) {
      return jsonResponse({
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: buildImportInstructionsPayload(shop?.name),
      });
    }

    if (!shop) {
      return ephemeralReply(
        shops.length === 0
          ? 'No shops exist in this server yet. Run `/shop create` first.'
          : 'This server has multiple shops. Please specify the `prefix` option in `/shop import`.',
      );
    }

    const attachments = (
      (interaction.data as { resolved?: { attachments?: Record<string, { url: string; filename: string; size: number }> } })
        ?.resolved?.attachments ?? {}
    );
    const attachment = attachments[String(fileId)];
    if (!attachment?.url) {
      return ephemeralReply('Could not read the attached CSV file. Please try uploading again.');
    }
    if (!attachment.filename.toLowerCase().endsWith('.csv')) {
      return ephemeralReply('Please attach a `.csv` file.');
    }
    if (attachment.size > 512 * 1024) {
      return ephemeralReply('CSV file is too large (max 512 KB).');
    }

    const userId = getActorId(interaction) ?? '';
    const appId = interaction.application_id;
    const token = interaction.token;

    ctx.waitUntil(
      (async () => {
        const followupUrl = `https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`;
        const sendFollowup = async (body: Record<string, unknown>) => {
          await fetch(followupUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
        };

        try {
          const res = await fetch(attachment.url);
          if (!res.ok) {
            await sendFollowup({
              content: `⚠️ Failed to download CSV attachment (HTTP ${res.status}).`,
            });
            return;
          }
          const csvText = await res.text();
          const previewRes = await createImportDraftPreview(env, shop, userId, csvText);
          const payload = (await previewRes.json()) as { data?: Record<string, unknown> };
          if (payload.data) {
            const { flags: _flags, ...rest } = payload.data;
            await sendFollowup(rest);
          } else {
            await sendFollowup({ content: '⚠️ Could not build CSV preview.' });
          }
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          console.error('CSV import failed:', detail);
          await sendFollowup({
            content: `⚠️ CSV import failed: \`${detail.slice(0, 300)}\``,
          });
        }
      })(),
    );

    return jsonResponse({
      type: 5, // DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE
      data: { flags: 1 << 6 },
    });
  }

  return ephemeralReply(`Unknown \`/shop\` subcommand: \`${sub.name}\`.`);
}
