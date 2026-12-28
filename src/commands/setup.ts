import {
  ASSETS_CHANNEL_TOPIC,
  DISCORD_PERMISSIONS,
  type Env,
} from '../config';
import {
  addGuildCurrency,
  listGuildCurrencies,
  removeGuildCurrency,
} from '../db/currencies';
import { getGuildSettings, upsertAssetsChannel } from '../db/guildSettings';
import { updateChannelTopic } from '../discord/api';
import {
  type DiscordInteraction,
  ephemeralReply,
  hasAnyPermission,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import { ButtonStyle, ComponentType } from '../ui/catalog';

function isSetupAdmin(interaction: DiscordInteraction): boolean {
  return hasAnyPermission(
    interaction.member?.permissions,
    DISCORD_PERMISSIONS.ADMINISTRATOR,
    DISCORD_PERMISSIONS.MANAGE_GUILD,
  );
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

async function buildSetupPanelData(db: D1Database, guildId: string) {
  const [current, currencies] = await Promise.all([
    getGuildSettings(db, guildId),
    listGuildCurrencies(db, guildId),
  ]);
  const currentLine = current?.assets_channel_id
    ? `<#${current.assets_channel_id}>`
    : '_Not set yet_';
  const currencyLine =
    currencies.length === 0
      ? '_None added yet (free-text fallback active)_'
      : currencies.map((c) => `• ${c}`).join('\n');

  const components: Array<{ type: number; components: unknown[] }> = [
    {
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: 8, // CHANNEL_SELECT
          custom_id: 'sc:setup:assets_channel',
          placeholder: 'Select assets channel...',
          channel_types: [0], // GUILD_TEXT
        },
      ],
    },
    {
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Add Currency',
          custom_id: 'sc:setup:add_currency',
        },
      ],
    },
  ];

  if (currencies.length > 0) {
    components.push({
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: 3, // STRING_SELECT
          custom_id: 'sc:setup:rm_currency',
          placeholder: 'Remove currency...',
          options: currencies.slice(0, 25).map((c) => ({
            label: c.slice(0, 100),
            value: c.slice(0, 100),
          })),
        },
      ],
    });
  }

  return {
    embeds: [
      {
        title: 'Supply Crate — Server Setup',
        description: 'Configure server-wide defaults below.',
        fields: [
          { name: 'Assets Channel', value: currentLine, inline: false },
          { name: 'Server Currencies', value: currencyLine.slice(0, 1024), inline: false },
        ],
      },
    ],
    flags: 1 << 6,
    components,
  };
}

export async function handleSetupCommand(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) {
    return ephemeralReply('This command can only be used inside a server.');
  }
  if (!isSetupAdmin(interaction)) {
    return ephemeralReply('Admins or Server Managers only.');
  }

  const channelOpt = interaction.data?.options?.find(
    (opt) => opt.name === 'assets_channel',
  );
  const directChannelId =
    typeof channelOpt?.value === 'string' ? channelOpt.value : null;

  if (directChannelId) {
    return saveAssetsChannel(guildId, directChannelId, env, ctx);
  }

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: await buildSetupPanelData(env.DB, guildId),
  });
}

export async function handleSetupComponent(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isSetupAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const customId = interaction.data?.custom_id ?? '';
  if (customId === 'sc:setup:assets_channel') {
    const selectedId = interaction.data?.values?.[0];
    if (!selectedId) return ephemeralReply('No channel selected.');
    return saveAssetsChannel(guildId, selectedId, env, ctx);
  }

  if (customId === 'sc:setup:add_currency') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:setup_modal:add_currency',
        title: 'Add Server Currency',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'currency_name',
                label: 'Currency Name',
                style: 1,
                required: true,
                max_length: 40,
                placeholder: 'Enter currency name',
              },
            ],
          },
        ],
      },
    });
  }

  if (customId === 'sc:setup:rm_currency') {
    const name = interaction.data?.values?.[0];
    if (!name) return ephemeralReply('No currency selected.');
    await removeGuildCurrency(env.DB, guildId, name);
    const { flags: _flags, ...updateData } = await buildSetupPanelData(env.DB, guildId);
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: updateData,
    });
  }

  return ephemeralReply('Unknown setup action.');
}

export async function handleSetupModal(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isSetupAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const customId = interaction.data?.custom_id ?? '';
  if (customId === 'sc:setup_modal:add_currency') {
    const name = getModalValue(interaction, 'currency_name').trim();
    if (!name) return ephemeralReply('Currency name cannot be empty.');
    await addGuildCurrency(env.DB, guildId, name);
    const { flags: _flags, ...updateData } = await buildSetupPanelData(env.DB, guildId);
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: updateData,
    });
  }

  return ephemeralReply('Unknown setup modal.');
}

async function saveAssetsChannel(
  guildId: string,
  assetsChannelId: string,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  await upsertAssetsChannel(env.DB, guildId, assetsChannelId);

  ctx.waitUntil(
    updateChannelTopic(env.DISCORD_TOKEN, assetsChannelId, ASSETS_CHANNEL_TOPIC).catch(
      (err) => console.error('Failed to update #bot-assets topic:', err),
    ),
  );

  return ephemeralReply(
    `Server setup saved. Asset channel set to <#${assetsChannelId}>.` +
      `\nReminder: *${ASSETS_CHANNEL_TOPIC}*`,
  );
}
