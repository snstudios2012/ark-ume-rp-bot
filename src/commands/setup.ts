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

  let topicNotice = '';
  try {
    await updateChannelTopic(env.DISCORD_TOKEN, assetsChannelId, ASSETS_CHANNEL_TOPIC);
  } catch {
    topicNotice =
      `\n(Could not update the channel topic automatically — please set it to: *"${ASSETS_CHANNEL_TOPIC}"*)`;
  }

  return ephemeralReply(
    `Server setup saved. Asset channel set to <#${assetsChannelId}>.` +
      `\nReminder: *${ASSETS_CHANNEL_TOPIC}*${topicNotice}`,
  );
}
