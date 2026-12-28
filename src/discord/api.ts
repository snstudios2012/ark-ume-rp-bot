const DISCORD_API_BASE = 'https://discord.com/api/v10';

export class DiscordApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    public readonly body: string,
  ) {
    super(`Discord API ${status} on ${path}: ${body}`);
    this.name = 'DiscordApiError';
  }
}

export async function discordFetch<T = unknown>(
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bot ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new DiscordApiError(res.status, path, text);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function updateChannelTopic(
  token: string,
  channelId: string,
  topic: string,
): Promise<void> {
  await discordFetch(token, `/channels/${channelId}`, {
    method: 'PATCH',
    body: JSON.stringify({ topic }),
  });
}

export async function uploadFileToChannel(
  token: string,
  channelId: string,
  filename: string,
  bytes: ArrayBuffer | Uint8Array,
  contentType: string,
  caption?: string,
): Promise<{ id: string; url: string }> {
  const form = new FormData();
  form.append(
    'payload_json',
    JSON.stringify({ content: caption ?? '' }),
  );
  form.append(
    'files[0]',
    new Blob([bytes], { type: contentType }),
    filename,
  );

  const message = await discordFetch<{
    id: string;
    attachments?: Array<{ url: string }>;
  }>(token, `/channels/${channelId}/messages`, {
    method: 'POST',
    body: form,
  });

  const url = message.attachments?.[0]?.url;
  if (!url) {
    throw new Error('Discord message upload did not return an attachment URL');
  }
  return { id: message.id, url };
}

export async function fetchMessageAttachmentUrl(
  token: string,
  channelId: string,
  messageId: string,
): Promise<string | null> {
  const message = await discordFetch<{
    attachments?: Array<{ url: string }>;
  }>(token, `/channels/${channelId}/messages/${messageId}`);
  return message.attachments?.[0]?.url ?? null;
}

export interface CreateGuildChannelInput {
  name: string;
  type: 0 | 4; // 0 = text channel, 4 = category
  parent_id?: string;
  permission_overwrites?: Array<{
    id: string;
    type: 0 | 1; // 0 = role, 1 = member
    allow?: string;
    deny?: string;
  }>;
}

export async function createGuildChannel(
  token: string,
  guildId: string,
  input: CreateGuildChannelInput,
): Promise<{ id: string; name: string }> {
  return discordFetch<{ id: string; name: string }>(
    token,
    `/guilds/${guildId}/channels`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

