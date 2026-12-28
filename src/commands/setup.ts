import {
  ASSETS_CHANNEL_TOPIC,
  DISCORD_PERMISSIONS,
  type Env,
} from '../config';
import { upsertAssetsChannel } from '../db/guildSettings';
import { updateChannelTopic } from '../discord/api';
import {
  type DiscordInteraction,
  ephemeralReply,
  hasAnyPermission,
} from '../discord/types';

export async function handleSetupCommand(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!interaction.guild_id) {
    return ephemeralReply('This command can only be used inside a server.');
  }

  const isAdmin = hasAnyPermission(
    interaction.member?.permissions,
    DISCORD_PERMISSIONS.ADMINISTRATOR,
    DISCORD_PERMISSIONS.MANAGE_GUILD,
  );
  if (!isAdmin) {
    return ephemeralReply('Admins or Server Managers only.');
  }

  const channelOpt = interaction.data?.options?.find(
    (opt) => opt.name === 'assets_channel',
  );
  const assetsChannelId =
    typeof channelOpt?.value === 'string' ? channelOpt.value : null;
  if (!assetsChannelId) {
    return ephemeralReply('Please select a private `#bot-assets` channel.');
  }

  await upsertAssetsChannel(env.DB, interaction.guild_id, assetsChannelId);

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
