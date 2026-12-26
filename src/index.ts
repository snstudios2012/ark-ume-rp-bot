import { getOwnedChibiIds } from './db/licenses';
import { getOrCreateDefaultSave, incrementDeathCount } from './db/saves';
import {
  isAdminCustomId,
  isPanelOwner,
  isServerAdmin,
} from './discord/permissions';
import { verifyDiscordSignature } from './discord/verify';
import { calculateChibiPassives } from './game/chibi-passives';
import { handleAdminComponent, handleAdminModal } from './routes/admin';
import {
  ephemeralMessage,
  jsonResponse,
  type DiscordInteraction,
  type Env,
  type RouteContext,
} from './routes/context';
import { handleDailyComponent } from './routes/daily';
import { handleLeaderboardComponent } from './routes/leaderboard';
import {
  handleOnboardingComponent,
  handleOnboardingModal,
} from './routes/onboarding';
import { handlePursuitsComponent } from './routes/pursuits';
import { handleSavesComponent, handleSavesModal } from './routes/saves';
import {
  handleShopInventoryComponent,
  handleSpecialCardModal,
} from './routes/shop-inventory';
import { handleTradingComponent, handleTradingModal } from './routes/trading';
import { handleVaultComponent } from './routes/vault';
import { buildConfirmResponse } from './ui/confirm';
import { buildDashboardResponse } from './ui/dashboard';

export type { Env };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const rawBody = await request.text();

    const isValid = await verifyDiscordSignature(
      request,
      env.DISCORD_PUBLIC_KEY,
      rawBody
    );

    if (!isValid) {
      return new Response('Invalid request signature', { status: 401 });
    }

    let interaction: DiscordInteraction;
    try {
      interaction = JSON.parse(rawBody) as DiscordInteraction;
    } catch {
      return new Response('Bad Request', { status: 400 });
    }

    // 1 = PING
    if (interaction.type === 1) {
      return jsonResponse({ type: 1 });
    }

    const user = interaction.member?.user ?? interaction.user;
    if (!user) {
      return jsonResponse({ error: 'Missing user in interaction' }, 400);
    }

    const guildId = interaction.guild_id ?? 'dm';
    const displayName = user.global_name ?? user.username;

    try {
      // 2 = APPLICATION_COMMAND (/ark)
      if (interaction.type === 2 && interaction.data?.name === 'ark') {
        const [save, admin] = await Promise.all([
          getOrCreateDefaultSave(env.DB, guildId, user.id),
          isServerAdmin(interaction, env.DB),
        ]);
        const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
        const passives = calculateChibiPassives(
          chibiIds,
          save.streak_shields_used,
          save.free_rerolls_used
        );
        return jsonResponse(
          buildDashboardResponse(save, displayName, admin, 4, passives)
        );
      }

      // 3 = MESSAGE_COMPONENT
      if (interaction.type === 3) {
        const customId = interaction.data?.custom_id ?? '';

        if (!isPanelOwner(interaction, user.id)) {
          return ephemeralMessage(
            'This panel belongs to another player. Run `/ark` to open your own dashboard.'
          );
        }

        const ctx: RouteContext = { env, interaction, guildId, user, customId };

        if (isAdminCustomId(customId)) {
          return handleAdminComponent(ctx);
        }

        if (customId === 'nav:dashboard') {
          const [save, admin] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            isServerAdmin(interaction, env.DB),
          ]);
          const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
          const passives = calculateChibiPassives(
            chibiIds,
            save.streak_shields_used,
            save.free_rerolls_used
          );
          return jsonResponse(
            buildDashboardResponse(save, displayName, admin, 7, passives)
          );
        }

        if (customId === 'dash:death_plus') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          return jsonResponse(
            buildConfirmResponse({
              title: 'Confirm Death +1',
              description:
                `Record a death on save slot **${save.name}**?\n` +
                `Current deaths: **${save.death_count ?? 0}** → **${(save.death_count ?? 0) + 1}**`,
              confirmLabel: 'Confirm Death +1',
              confirmCustomId: 'dash:death_ok',
              cancelCustomId: 'nav:dashboard',
              danger: true,
            })
          );
        }

        if (customId === 'dash:death_ok') {
          const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          await incrementDeathCount(env.DB, save.save_id, 1);
          const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
          const [admin, chibiIds] = await Promise.all([
            isServerAdmin(interaction, env.DB),
            getOwnedChibiIds(env.DB, updated.save_id),
          ]);
          const passives = calculateChibiPassives(
            chibiIds,
            updated.streak_shields_used,
            updated.free_rerolls_used
          );
          return jsonResponse(
            buildDashboardResponse(updated, displayName, admin, 7, passives)
          );
        }

        const response =
          (await handleSavesComponent(ctx)) ??
          (await handleOnboardingComponent(ctx, displayName)) ??
          (await handleDailyComponent(ctx)) ??
          (await handlePursuitsComponent(ctx)) ??
          (await handleShopInventoryComponent(ctx)) ??
          (await handleTradingComponent(ctx)) ??
          (await handleLeaderboardComponent(ctx)) ??
          (await handleVaultComponent(ctx));

        if (response) return response;

        return ephemeralMessage(
          `Navigation button \`${customId || 'unknown'}\` is coming soon!`
        );
      }

      // 5 = MODAL_SUBMIT
      if (interaction.type === 5) {
        const customId = interaction.data?.custom_id ?? '';
        const rawValue =
          interaction.data?.components?.[0]?.components?.[0]?.value ?? '';
        const ctx: RouteContext = { env, interaction, guildId, user, customId };

        if (isAdminCustomId(customId)) {
          return handleAdminModal(ctx, rawValue);
        }

        const response =
          (await handleTradingModal(ctx)) ??
          (await handleSpecialCardModal(ctx)) ??
          (await handleOnboardingModal(ctx, rawValue, displayName)) ??
          (await handleSavesModal(ctx, rawValue));

        if (response) return response;
      }

      return jsonResponse({ error: 'Unhandled interaction type' }, 400);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error.';
      console.error('Interaction error:', err);
      return ephemeralMessage(`❌ ${message}`);
    }
  },
};
