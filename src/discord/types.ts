export const InteractionType = {
  PING: 1,
  APPLICATION_COMMAND: 2,
  MESSAGE_COMPONENT: 3,
  APPLICATION_COMMAND_AUTOCOMPLETE: 4,
  MODAL_SUBMIT: 5,
} as const;

export const InteractionResponseType = {
  PONG: 1,
  CHANNEL_MESSAGE_WITH_SOURCE: 4,
  DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE: 5,
  DEFERRED_UPDATE_MESSAGE: 6,
  UPDATE_MESSAGE: 7,
  MODAL: 9,
} as const;

export const MessageFlags = {
  EPHEMERAL: 1 << 6,
} as const;

export interface DiscordCommandOption {
  name: string;
  type: number;
  value?: string | number | boolean;
  options?: DiscordCommandOption[];
}

export interface DiscordMember {
  user?: { id: string; username: string };
  roles: string[];
  permissions?: string;
}

export interface DiscordInteraction {
  id: string;
  application_id: string;
  type: number;
  guild_id?: string;
  channel_id?: string;
  token: string;
  member?: DiscordMember;
  user?: { id: string; username: string };
  data?: {
    id?: string;
    name?: string;
    custom_id?: string;
    values?: string[];
    options?: DiscordCommandOption[];
    components?: Array<{
      type: number;
      components?: Array<{ custom_id?: string; value?: string; values?: string[] }>;
      component?: { custom_id?: string; value?: string; values?: string[] };
    }>;
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function ephemeralReply(content: string): Response {
  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: {
      content,
      flags: MessageFlags.EPHEMERAL,
    },
  });
}

export function hasAnyPermission(
  permissionsStr: string | undefined,
  ...flags: bigint[]
): boolean {
  if (!permissionsStr) return false;
  try {
    const bits = BigInt(permissionsStr);
    return flags.some((flag) => (bits & flag) === flag);
  } catch {
    return false;
  }
}
