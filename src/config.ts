export interface Env {
  DB: D1Database;
  DISCORD_TOKEN: string;
  DISCORD_BOT_TOKEN?: string;
  DISCORD_PUBLIC_KEY: string;
  DISCORD_APPLICATION_ID: string;
  ASSET_UPLOAD_MODE?: 'upload' | 'link_fallback';
}

export function getDiscordToken(env: Env): string {
  return env.DISCORD_TOKEN ?? env.DISCORD_BOT_TOKEN ?? '';
}

export const SHOP_DEFAULTS = {
  paymentType: 'in_game_fee',
  deliveryType: 'ticket_channel',
  defaultStackMode: 'highest_only' as const,
  maxOpenTicketsPerBuyer: 1,
  maxLinesPerTicket: 10,
  maxQtyPerLine: 10,
  overrideWaitHours: 24,
  draftReminderHours: 12,
} as const;

export const DISCORD_PERMISSIONS = {
  ADMINISTRATOR: 1n << 3n,
  MANAGE_GUILD: 1n << 5n,
} as const;

export const ASSETS_CHANNEL_TOPIC =
  'Do not delete bot messages here — deleting a source message breaks images in #catalog.';

export function nowEpoch(): number {
  return Math.floor(Date.now() / 1000);
}
