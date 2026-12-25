import { EPHEMERAL_FLAG } from '../ui/flags';

export interface Env {
  DB: D1Database;
  DISCORD_PUBLIC_KEY: string;
}

export interface InteractionUser {
  id: string;
  username: string;
  global_name?: string | null;
}

export interface DiscordInteraction {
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
    user?: InteractionUser;
  };
  user?: InteractionUser;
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

export interface RouteContext {
  env: Env;
  interaction: DiscordInteraction;
  guildId: string;
  user: InteractionUser;
  customId: string;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function ephemeralMessage(content: string): Response {
  return jsonResponse({
    type: 4,
    data: {
      flags: EPHEMERAL_FLAG,
      content,
    },
  });
}

export function getModalValue(
  interaction: DiscordInteraction,
  customId: string
): string {
  for (const row of interaction.data?.components ?? []) {
    for (const comp of row.components ?? []) {
      if (comp.custom_id === customId) {
        return comp.value ?? '';
      }
    }
  }
  return '';
}
