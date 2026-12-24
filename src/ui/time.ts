/**
 * Standing Time Display Rule:
 * - Store and calculate all timestamps/resets internally in UTC.
 * - Always display times to users in their local timezone via Discord dynamic timestamps (<t:unix:style>).
 */
export type DiscordTimestampStyle = 't' | 'T' | 'd' | 'D' | 'f' | 'F' | 'R';

export function toUnixSeconds(isoOrDate: string | Date): number {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return Math.floor(date.getTime() / 1000);
}

export function formatLocalTimestamp(
  isoOrDate: string | Date,
  style: DiscordTimestampStyle = 'f'
): string {
  return `<t:${toUnixSeconds(isoOrDate)}:${style}>`;
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  return next.toISOString();
}
