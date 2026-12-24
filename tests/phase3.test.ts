import { describe, expect, it } from 'vitest';
import { calculateChibiPassives } from '../src/game/chibi-passives';
import {
  formatLocalTimestamp,
  getNextUtcMidnightIso,
  toUnixSeconds,
} from '../src/ui/time';

describe('chibi passives math', () => {
  it('calculates per-owned-license bonuses across rarity tiers', () => {
    // chibis from chibiDB.json:
    // chibi_achatina (Common), chibi_allosaurus (Uncommon), chibi_party_rex (Legendary)
    const summary = calculateChibiPassives(
      ['chibi_achatina', 'chibi_allosaurus', 'chibi_party_rex'],
      0,
      0
    );
    expect(summary.commonCount).toBe(1);
    expect(summary.dailyPassiveCoins).toBe(1);
    expect(summary.uncommonCount).toBe(1);
    expect(summary.coinMultiplierBonusPct).toBe(0.5);
    expect(summary.legendaryCount).toBe(1);
    expect(summary.freeRerollsTotal).toBe(1);
    expect(summary.freeRerollsLeft).toBe(1);
  });

  it('tracks consumed rerolls and streak shields without going negative', () => {
    const summary = calculateChibiPassives(['chibi_party_rex'], 2, 5);
    expect(summary.streakShieldsLeft).toBe(0);
    expect(summary.freeRerollsLeft).toBe(0);
  });
});

describe('time display helper', () => {
  it('formats UTC timestamps as Discord local-time tags', () => {
    const iso = '2026-12-25T00:00:00.000Z';
    const unix = toUnixSeconds(iso);
    expect(formatLocalTimestamp(iso, 'f')).toBe(`<t:${unix}:f>`);
    expect(formatLocalTimestamp(iso, 'R')).toBe(`<t:${unix}:R>`);
  });

  it('computes next UTC midnight correctly', () => {
    const now = new Date('2026-12-24T14:30:00.000Z');
    expect(getNextUtcMidnightIso(now)).toBe('2026-12-25T00:00:00.000Z');
  });
});
