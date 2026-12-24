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

export function formatResetTimeLabel(hourUtc: number, minuteUtc: number): string {
  return `${String(hourUtc).padStart(2, '0')}:${String(minuteUtc).padStart(2, '0')}`;
}

/**
 * Returns the active game-day key (YYYY-MM-DD) based on a server's configured UTC reset time.
 * Default is 00:00 UTC.
 */
export function getCurrentResetDateKey(
  now: Date = new Date(),
  resetHourUtc = 0,
  resetMinuteUtc = 0
): string {
  const offsetMs = (resetHourUtc * 60 + resetMinuteUtc) * 60 * 1000;
  const shifted = new Date(now.getTime() - offsetMs);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Returns the next occurrence of resetHourUtc:resetMinuteUtc UTC as an ISO string.
 */
export function getNextResetIso(
  now: Date = new Date(),
  resetHourUtc = 0,
  resetMinuteUtc = 0
): string {
  const candidate = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      resetHourUtc,
      resetMinuteUtc,
      0
    )
  );
  if (candidate.getTime() <= now.getTime()) {
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  }
  return candidate.toISOString();
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  return getNextResetIso(now, 0, 0);
}
