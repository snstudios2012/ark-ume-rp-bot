import {
  createSave,
  deleteSave,
  getOrCreateDefaultSave,
  getSaves,
  renameSave,
  switchActiveSave,
} from './db/saves';
import {
  isAdminCustomId,
  isPanelOwner,
  isServerAdmin,
} from './discord/permissions';
import { verifyDiscordSignature } from './discord/verify';
import { buildDashboardResponse } from './ui/dashboard';
import { EPHEMERAL_FLAG } from './ui/flags';
import {
  buildAdminPlaceholderResponse,
  buildDeleteConfirmResponse,
  buildSaveNameModal,
  buildSavesResponse,
} from './ui/saves';

export interface Env {
  DB: D1Database;
  DISCORD_PUBLIC_KEY: string;
}

interface DiscordInteraction {
  type: number;
  guild_id?: string;
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    components?: Array<{
      components?: Array<{
        custom_id?: string;
        value?: string;
      }>;
    }>;
  };
  member?: {
    permissions?: string;
    roles?: string[];
    user?: {
      id: string;
      username: string;
      global_name?: string | null;
    };
  };
  user?: {
    id: string;
    username: string;
    global_name?: string | null;
  };
  message?: {
    interaction_metadata?: {
      user?: {
        id: string;
      };
    };
    interaction?: {
      user?: {
        id: string;
      };
    };
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function ephemeralMessage(content: string) {
  return jsonResponse({
    type: 4,
    data: {
      flags: EPHEMERAL_FLAG,
      content,
    },
  });
}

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

    const interaction = JSON.parse(rawBody) as DiscordInteraction;

    // 1 = PING
    if (interaction.type === 1) {
      return jsonResponse({ type: 1 });
    }

    const user = interaction.member?.user ?? interaction.user;
    if (!user) {
      return jsonResponse({ error: 'Missing user context' }, 400);
    }

    const guildId = interaction.guild_id ?? 'dm';
    const displayName = user.global_name ?? user.username;

    try {
      // 2 = APPLICATION_COMMAND
      if (interaction.type === 2 && interaction.data?.name === 'ark') {
        const [save, admin] = await Promise.all([
          getOrCreateDefaultSave(env.DB, guildId, user.id),
          isServerAdmin(interaction, env.DB),
        ]);
        return jsonResponse(buildDashboardResponse(save, displayName, admin, 4));
      }

      // 3 = MESSAGE_COMPONENT
      if (interaction.type === 3) {
        const customId = interaction.data?.custom_id ?? '';

        if (!isPanelOwner(interaction, user.id)) {
          return ephemeralMessage(
            'This panel belongs to another player. Run `/ark` to open your own dashboard.'
          );
        }

        if (isAdminCustomId(customId)) {
          const admin = await isServerAdmin(interaction, env.DB);
          if (!admin) {
            return ephemeralMessage(
              'You do not have server admin permission for this action.'
            );
          }
          if (customId === 'nav:admin') {
            return jsonResponse(buildAdminPlaceholderResponse());
          }
          return ephemeralMessage(
            `Admin action \`${customId}\` is not yet implemented.`
          );
        }

        if (customId === 'nav:dashboard') {
          const [save, admin] = await Promise.all([
            getOrCreateDefaultSave(env.DB, guildId, user.id),
            isServerAdmin(interaction, env.DB),
          ]);
          return jsonResponse(buildDashboardResponse(save, displayName, admin, 7));
        }

        if (customId === 'nav:saves') {
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId === 'save:switch_select') {
          const selectedSaveId = interaction.data?.values?.[0];
          if (!selectedSaveId) {
            return ephemeralMessage('No save slot selected.');
          }
          await switchActiveSave(env.DB, guildId, user.id, selectedSaveId);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId.startsWith('save:create:')) {
          const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
          return jsonResponse(
            buildSaveNameModal(
              `modal:save_create:${slotNumber}`,
              `Create Save Slot ${slotNumber}`
            )
          );
        }

        if (customId.startsWith('save:rename:')) {
          const saveId = customId.split(':')[2] ?? '';
          const saves = await getSaves(env.DB, guildId, user.id);
          const target = saves.find((s) => s.save_id === saveId);
          if (!target) {
            return ephemeralMessage('Save slot not found.');
          }
          return jsonResponse(
            buildSaveNameModal(
              `modal:save_rename:${saveId}`,
              `Rename Slot ${target.slot_number}`,
              target.name
            )
          );
        }

        if (customId.startsWith('save:del_ask:')) {
          const saveId = customId.split(':')[2] ?? '';
          const saves = await getSaves(env.DB, guildId, user.id);
          const target = saves.find((s) => s.save_id === saveId);
          if (!target) {
            return ephemeralMessage('Save slot not found.');
          }
          return jsonResponse(buildDeleteConfirmResponse(target));
        }

        if (customId.startsWith('save:del_confirm:')) {
          const saveId = customId.split(':')[2] ?? '';
          await deleteSave(env.DB, guildId, user.id, saveId);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        return ephemeralMessage(
          `Navigation button \`${customId || 'unknown'}\` is coming soon!`
        );
      }

      // 5 = MODAL_SUBMIT
      if (interaction.type === 5) {
        const customId = interaction.data?.custom_id ?? '';
        const rawName =
          interaction.data?.components?.[0]?.components?.[0]?.value ?? '';

        if (isAdminCustomId(customId)) {
          const admin = await isServerAdmin(interaction, env.DB);
          if (!admin) {
            return ephemeralMessage(
              'You do not have server admin permission for this action.'
            );
          }
          return ephemeralMessage(
            `Admin modal \`${customId}\` is not yet implemented.`
          );
        }

        if (customId.startsWith('modal:save_create:')) {
          const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
          await createSave(env.DB, guildId, user.id, slotNumber, rawName);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }

        if (customId.startsWith('modal:save_rename:')) {
          const saveId = customId.split(':')[2] ?? '';
          await renameSave(env.DB, guildId, user.id, saveId, rawName);
          const saves = await getSaves(env.DB, guildId, user.id);
          return jsonResponse(buildSavesResponse(saves, 7));
        }
      }

      return jsonResponse({ error: 'Unhandled interaction type' }, 400);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error.';
      console.error('Interaction error:', err);
      return ephemeralMessage(`❌ ${message}`);
    }
  },
};
