import {
  ASSETS_CHANNEL_TOPIC,
  DISCORD_PERMISSIONS,
  type Env,
} from '../config';
import { getGuildSettings, upsertAssetsChannel } from '../db/guildSettings';
import { updateChannelTopic } from '../discord/api';
import {
  type DiscordInteraction,
  ephemeralReply,
  hasAnyPermission,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import { ComponentType } from '../ui/catalog';

function isSetupAdmin(interaction: DiscordInteraction): boolean {
  return hasAnyPermission(
    interaction.member?.permissions,
    DISCORD_PERMISSIONS.ADMINISTRATOR,
    DISCORD_PERMISSIONS.MANAGE_GUILD,
  );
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

  const current = await getGuildSettings(env.DB, guildId);
  const currentLine = current?.assets_channel_id
    ? `Current assets channel: <#${current.assets_channel_id}>`
    : 'Current assets channel: _Not set yet_';

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: {
      embeds: [
        {
          title: 'Supply Crate — Server Setup',
          description:
            `${currentLine}\n\n` +
            'Select your private `#bot-assets` channel below. It will be saved immediately.\n' +
            `_*${ASSETS_CHANNEL_TOPIC}*_`,
        },
      ],
      flags: 1 << 6,
      components: [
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
      ],
    },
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

  const selectedId = interaction.data?.values?.[0];
  if (!selectedId) return ephemeralReply('No channel selected.');
  return saveAssetsChannel(guildId, selectedId, env, ctx);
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
