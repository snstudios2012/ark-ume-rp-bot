import { describe, expect, it } from 'vitest';
import {
  getGuildSettings,
  setGuildDailyResetTime,
} from '../src/db/guild-settings';
import { getCurrentResetDateKey, getNextResetIso } from '../src/ui/time';
import { createMockD1 } from './helpers/mock-d1';

describe('server daily reset time', () => {
  it('defaults to 00:00 UTC when guild_settings row is missing', async () => {
    const db = createMockD1();
    const settings = await getGuildSettings(db, 'guild-new');
    expect(settings.daily_reset_hour_utc).toBe(0);
    expect(settings.daily_reset_minute_utc).toBe(0);
  });

  it('persists custom reset time per guild', async () => {
    const db = createMockD1();
    await setGuildDailyResetTime(db, 'guild-1', 5, 30);
    const settings = await getGuildSettings(db, 'guild-1');
    expect(settings.daily_reset_hour_utc).toBe(5);
    expect(settings.daily_reset_minute_utc).toBe(30);
  });

  it('shifts game-day key and next reset ISO using configured reset time', () => {
    // Reset is 05:30 UTC
    const beforeReset = new Date('2026-12-24T04:00:00.000Z');
    const afterReset = new Date('2026-12-24T06:00:00.000Z');

    expect(getCurrentResetDateKey(beforeReset, 5, 30)).toBe('2026-12-23');
    expect(getCurrentResetDateKey(afterReset, 5, 30)).toBe('2026-12-24');

    expect(getNextResetIso(beforeReset, 5, 30)).toBe(
      '2026-12-24T05:30:00.000Z'
    );
    expect(getNextResetIso(afterReset, 5, 30)).toBe(
      '2026-12-25T05:30:00.000Z'
    );
  });
});
