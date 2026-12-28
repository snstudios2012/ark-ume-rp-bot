import { fetchMessageAttachmentUrl, uploadFileToChannel } from '../discord/api';

export interface StoredAsset {
  imageUrl: string;
  assetChannelId: string | null;
  assetMessageId: string | null;
}

/**
 * Strip expiring Discord CDN query params (?ex=...&is=...&hm=...) so we store
 * the bare attachment URL alongside channel/message IDs.
 */
export function stripCdnQueryParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname === 'cdn.discordapp.com' ||
      parsed.hostname === 'media.discordapp.net'
    ) {
      return `${parsed.origin}${parsed.pathname}`;
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

/**
 * Re-upload an attachment URL into #bot-assets when direct CDN fetch returns 200 OK.
 * Returns { ok: false, status } on HTTP 403/non-2xx so callers can fall back to link_fallback.
 */
export async function probeAndMirrorToAssets(
  token: string,
  assetsChannelId: string,
  sourceUrl: string,
  filename: string,
  caption: string,
): Promise<{ ok: true; asset: StoredAsset } | { ok: false; status: number }> {
  const res = await fetch(sourceUrl);
  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const contentType = res.headers.get('content-type') ?? 'application/octet-stream';
  const bytes = await res.arrayBuffer();
  const uploaded = await uploadFileToChannel(
    token,
    assetsChannelId,
    filename,
    bytes,
    contentType,
    caption,
  );

  return {
    ok: true,
    asset: {
      imageUrl: stripCdnQueryParams(uploaded.url),
      assetChannelId: assetsChannelId,
      assetMessageId: uploaded.id,
    },
  };
}

/**
 * Resolve a Discord message link (https://discord.com/channels/<guild>/<channel>/<message>)
 * via discord.com/api/ without downloading CDN bytes (used in ASSET_UPLOAD_MODE=link_fallback).
 */
export async function resolveAssetFromMessageLink(
  token: string,
  messageLink: string,
): Promise<StoredAsset | null> {
  const match = messageLink.match(
    /https:\/\/(?:ptb\.|canary\.)?discord\.com\/channels\/\d+\/(\d+)\/(\d+)/,
  );
  if (!match) return null;

  const [, channelId, messageId] = match;
  const rawUrl = await fetchMessageAttachmentUrl(token, channelId, messageId);
  if (!rawUrl) return null;

  return {
    imageUrl: stripCdnQueryParams(rawUrl),
    assetChannelId: channelId,
    assetMessageId: messageId,
  };
}

export function normalizeExternalImageUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    new URL(trimmed);
    return stripCdnQueryParams(trimmed);
  } catch {
    return null;
  }
}

export interface ChannelImageEntry {
  messageId: string;
  label: string;
  url: string;
}

export async function listChannelImagesPage(
  token: string,
  channelId: string,
  beforeMessageId?: string,
): Promise<{ images: ChannelImageEntry[]; nextBeforeId: string | null }> {
  const qs = beforeMessageId ? `?limit=25&before=${beforeMessageId}` : '?limit=25';
  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages${qs}`, {
    headers: { Authorization: `Bot ${token}` },
  });
  if (!res.ok) {
    return { images: [], nextBeforeId: null };
  }
  const messages = (await res.json()) as Array<{
    id: string;
    content?: string;
    attachments?: Array<{ url: string; filename?: string; content_type?: string }>;
  }>;

  const images: ChannelImageEntry[] = [];
  for (const m of messages) {
    for (const att of m.attachments ?? []) {
      const isImage =
        att.content_type?.startsWith('image/') ||
        /\.(png|jpe?g|gif|webp)$/i.test(att.filename ?? '');
      if (!isImage) continue;
      const caption = m.content?.trim();
      const label = (caption || att.filename || 'Image').slice(0, 100);
      images.push({
        messageId: m.id,
        label,
        url: stripCdnQueryParams(att.url),
      });
    }
  }

  const nextBeforeId = messages.length === 25 ? messages[messages.length - 1].id : null;
  return { images: images.slice(0, 25), nextBeforeId };
}

