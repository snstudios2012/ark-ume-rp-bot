import { describe, expect, it } from 'vitest';
import {
  type ActiveEvent,
  calculateOrderPricing,
  type CartLineInput,
} from '../src/services/pricing';

const NOW = 1_700_000_000;

function makeEvent(overrides: Partial<ActiveEvent>): ActiveEvent {
  return {
    id: overrides.id ?? 'ev-1',
    name: overrides.name ?? 'Sale',
    discountPercent: overrides.discountPercent ?? 20,
    discountTarget: overrides.discountTarget ?? 'fees_only',
    stackMode: overrides.stackMode ?? 'highest_only',
    scope: overrides.scope ?? 'shop',
    targetIds: overrides.targetIds ?? [],
    startsAt: overrides.startsAt ?? null,
    endsAt: overrides.endsAt ?? null,
    isActive: overrides.isActive ?? true,
  };
}

function makeLine(overrides: Partial<CartLineInput>): CartLineInput {
  return {
    kind: overrides.kind ?? 'item',
    refId: overrides.refId ?? 'item-1',
    categoryId: overrides.categoryId ?? 'cat-1',
    name: overrides.name ?? 'Test Item',
    quality: overrides.quality ?? 'single',
    qty: overrides.qty ?? 1,
    unitMats: overrides.unitMats ?? {},
    unitFees: overrides.unitFees ?? { Credits: 15 },
    isMixedQualityBundle: overrides.isMixedQualityBundle ?? false,
  };
}

describe('pricing engine', () => {
  it('15 units @ 20% + 20% highest_only -> 12', () => {
    const line = makeLine({ unitFees: { Credits: 15 } });
    const events = [
      makeEvent({ id: 'ev-1', discountPercent: 20, stackMode: 'highest_only' }),
      makeEvent({ id: 'ev-2', discountPercent: 20, stackMode: 'highest_only' }),
    ];
    const result = calculateOrderPricing([line], events, 'highest_only', NOW);
    expect(result.finalFees.Credits).toBe(12);
    expect(result.stackModeUsed).toBe('highest_only');
  });

  it('15 units @ 20% + 20% multiplicative -> 9.6 -> 10', () => {
    const line = makeLine({ unitFees: { Credits: 15 } });
    const events = [
      makeEvent({ id: 'ev-1', discountPercent: 20, stackMode: 'multiplicative' }),
      makeEvent({ id: 'ev-2', discountPercent: 20, stackMode: 'multiplicative' }),
    ];
    const result = calculateOrderPricing([line], events, 'highest_only', NOW);
    expect(result.finalFees.Credits).toBe(10);
    expect(result.stackModeUsed).toBe('multiplicative');
  });

  it('1 unit @ 20% off -> min 1', () => {
    const line = makeLine({ unitFees: { Credits: 1 } });
    const events = [makeEvent({ discountPercent: 20 })];
    const result = calculateOrderPricing([line], events, 'highest_only', NOW);
    expect(result.finalFees.Credits).toBe(1);
    expect(result.roundingNotes.some((n) => n.minOneApplied)).toBe(true);
  });

  it('1 unit @ 100% waive -> 0', () => {
    const line = makeLine({ unitFees: { Credits: 1 } });
    const events = [makeEvent({ discountPercent: 100 })];
    const result = calculateOrderPricing([line], events, 'highest_only', NOW);
    expect(result.finalFees.Credits).toBe(0);
  });

  it('mixed-quality bundle ignores event discount', () => {
    const line = makeLine({
      kind: 'bundle',
      quality: 'mixed',
      isMixedQualityBundle: true,
      unitFees: { Credits: 15 },
    });
    const events = [makeEvent({ discountPercent: 50 })];
    const result = calculateOrderPricing([line], events, 'highest_only', NOW);
    expect(result.finalFees.Credits).toBe(15);
    expect(result.appliedDiscounts).toHaveLength(0);
  });

  it('pricing hash changes when an active event changes', () => {
    const line = makeLine({ unitFees: { Credits: 15 } });
    const before = calculateOrderPricing([line], [], 'highest_only', NOW);
    const after = calculateOrderPricing(
      [line],
      [makeEvent({ discountPercent: 20 })],
      'highest_only',
      NOW,
    );
    expect(before.pricingHash).not.toBe(after.pricingHash);
  });
});
