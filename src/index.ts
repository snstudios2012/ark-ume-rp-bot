import type { Env } from './config';
import {
  handleCurrencyCommand,
  handleCurrencyComponent,
  handleCurrencyModal,
} from './commands/currency';
import { handleShopCommand } from './commands/shop';
import {
  handleShopPanelComponent,
  handleShopPanelModal,
} from './commands/shopPanel';
import {
  type DiscordInteraction,
  ephemeralReply,
  InteractionResponseType,
  InteractionType,
  jsonResponse,
} from './discord/types';
import { verifyDiscordSignature } from './discord/verify';
import { handleEventPanelComponent, handleEventPanelModal } from './handlers/eventPanel';
import { handleImportComponent } from './handlers/importPanel';
import { handleItemPanelComponent, handleItemPanelModal } from './handlers/itemPanel';
import { handleManageComponent, handleManageModal } from './handlers/manage';
import {
  handleOrderButton,
  handleTicketAction,
  handleTicketCategorySelect,
  handleTicketItemSelect,
  handleTicketModal,
  handleTicketOpen,
  handleTicketRemoveSelect,
} from './handlers/tickets';

async function handleInteraction(
  interaction: DiscordInteraction,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  if (interaction.type === InteractionType.PING) {
    return jsonResponse({ type: InteractionResponseType.PONG });
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND) {
    const commandName = interaction.data?.name;
    if (commandName === 'currency') {
      return handleCurrencyCommand(interaction, env);
    }
    if (commandName === 'shop') {
      return handleShopCommand(interaction, env, ctx);
    }
    return ephemeralReply(`Command \`/${commandName ?? 'unknown'}\` is not implemented yet.`);
  }

  if (interaction.type === InteractionType.MESSAGE_COMPONENT) {
    const customId = interaction.data?.custom_id ?? '';
    if (customId.startsWith('sc:cur:')) {
      return handleCurrencyComponent(interaction, env);
    }
    if (customId.startsWith('sc:sp:')) {
      return handleShopPanelComponent(interaction, env, ctx);
    }
    if (customId.startsWith('sc:ip:')) {
      return handleItemPanelComponent(interaction, env, ctx);
    }
    if (customId.startsWith('sc:ev:')) {
      return handleEventPanelComponent(interaction, env);
    }
    if (customId.startsWith('sc:imp:')) {
      return handleImportComponent(interaction, env, ctx);
    }
    if (customId.startsWith('sc:manage:') || customId.startsWith('sc:mgr:')) {
      return handleManageComponent(interaction, env, ctx);
    }
    if (customId.startsWith('sc:order:')) {
      return handleOrderButton(interaction, env);
    }
    if (customId.startsWith('sc:tk_open:') || customId.startsWith('sc:tk_abort:')) {
      return handleTicketOpen(interaction, env, ctx);
    }
    if (customId.startsWith('sc:tk_pick_cat:')) {
      return handleTicketCategorySelect(interaction, env);
    }
    if (customId.startsWith('sc:tk_pick_item:')) {
      return handleTicketItemSelect(interaction, env, ctx);
    }
    if (customId.startsWith('sc:tk_rm_item:')) {
      return handleTicketRemoveSelect(interaction, env, ctx);
    }
    if (customId.startsWith('sc:tk:')) {
      return handleTicketAction(interaction, env, ctx);
    }
  }

  if (interaction.type === InteractionType.MODAL_SUBMIT) {
    const customId = interaction.data?.custom_id ?? '';
    if (customId.startsWith('sc:cur_modal:')) {
      return handleCurrencyModal(interaction, env);
    }
    if (customId.startsWith('sc:sp_modal:')) {
      return handleShopPanelModal(interaction, env);
    }
    if (customId.startsWith('sc:ip_modal:')) {
      return handleItemPanelModal(interaction, env);
    }
    if (customId.startsWith('sc:ev_modal:')) {
      return handleEventPanelModal(interaction, env);
    }
    if (customId.startsWith('sc:modal:')) {
      return handleManageModal(interaction, env, ctx);
    }
    if (customId.startsWith('sc:tk_modal:')) {
      return handleTicketModal(interaction, env, ctx);
    }
  }

  return ephemeralReply('Interaction not implemented yet.');
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'GET') {
      return new Response('Supply Crate V1 Worker OK', { status: 200 });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const rawBody = await request.text();
    const valid = await verifyDiscordSignature(
      request,
      rawBody,
      env.DISCORD_PUBLIC_KEY,
    );
    if (!valid) {
      return new Response('Invalid request signature', { status: 401 });
    }

    let interaction: DiscordInteraction;
    try {
      interaction = JSON.parse(rawBody) as DiscordInteraction;
    } catch {
      return new Response('Invalid JSON body', { status: 400 });
    }

    const normalizedEnv: Env = env.DISCORD_TOKEN
      ? env
      : { ...env, DISCORD_TOKEN: env.DISCORD_BOT_TOKEN ?? '' };

    try {
      return await handleInteraction(interaction, normalizedEnv, ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Unhandled interaction error:', msg);
      return ephemeralReply(`⚠️ Something went wrong: \`${msg.slice(0, 300)}\``);
    }
  },

  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    const normalizedEnv: Env = env.DISCORD_TOKEN
      ? env
      : { ...env, DISCORD_TOKEN: env.DISCORD_BOT_TOKEN ?? '' };
    const { runHourlyDraftReminders } = await import('./services/cron');
    await runHourlyDraftReminders(normalizedEnv);
  },
};
