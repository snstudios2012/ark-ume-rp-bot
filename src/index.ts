import { getOrCreateActiveSave } from './db/queries';
import { verifyDiscordSignature } from './discord/verify';
import { buildDashboardResponse } from './ui/dashboard';

export interface Env {
  DB: D1Database;
  DISCORD_PUBLIC_KEY: string;
}

interface DiscordInteraction {
  type: number;
  data?: {
    name?: string;
    custom_id?: string;
  };
  member?: {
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
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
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

    // 2 = APPLICATION_COMMAND
    if (interaction.type === 2 && interaction.data?.name === 'ark') {
      const user = interaction.member?.user ?? interaction.user;
      if (!user) {
        return jsonResponse({ error: 'Missing user context' }, 400);
      }

      const save = await getOrCreateActiveSave(env.DB, user.id);
      const displayName = user.global_name ?? user.username;
      return jsonResponse(buildDashboardResponse(save, displayName));
    }

    // 3 = MESSAGE_COMPONENT (placeholder nav buttons)
    if (interaction.type === 3) {
      return jsonResponse({
        type: 4,
        data: {
          flags: 64, // EPHEMERAL
          content: `Navigation button \`${interaction.data?.custom_id ?? 'unknown'}\` is coming soon!`,
        },
      });
    }

    return jsonResponse({ error: 'Unhandled interaction type' }, 400);
  },
};
