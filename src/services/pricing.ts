import { addResourceMaps, type ResourceMap } from './resources';

export type StackMode = 'highest_only' | 'multiplicative';
export type DiscountTarget = 'fees_only' | 'mats_only' | 'both';
export type EventScope = 'shop' | 'category' | 'item';

export interface ActiveEvent {
  id: string;
  name: string;
  discountPercent: number; // 0..100
  discountTarget: DiscountTarget;
  stackMode: StackMode;
  scope: EventScope;
  targetIds: string[];
  startsAt: number | null;
  endsAt: number | null;
  isActive: boolean;
}

export interface CartLineInput {
  kind: 'item' | 'bundle';
  refId: string;
  categoryId: string;
  name: string;
  quality: 'prim' | 'hq' | 'single' | 'mixed';
  qty: number;
  /** Summed crafting materials for 1 unit of this line. */
  unitMats: ResourceMap;
  /** Base fee for 1 unit of this line (already reflects bundle sum/fixed/percent_off if applicable). */
  unitFees: ResourceMap;
  /** For mixed-quality dual-quality bundles, per-piece fees are used and bundle discount does not apply. */
  isMixedQualityBundle?: boolean;
}

export interface AppliedDiscount {
  eventId: string;
  name: string;
  discountPercent: number;
  discountTarget: DiscountTarget;
  stackMode: StackMode;
}

export interface RoundedLineNote {
  resource: string;
  bucket: 'mats' | 'fees';
  rawAfterDiscount: number;
  finalAmount: number;
  minOneApplied: boolean;
}

export interface PricingResult {
  originalMats: ResourceMap;
  originalFees: ResourceMap;
  finalMats: ResourceMap;
  finalFees: ResourceMap;
  effectiveMatsDiscountFactor: number;
  effectiveFeesDiscountFactor: number;
  stackModeUsed: StackMode;
  appliedDiscounts: AppliedDiscount[];
  roundingNotes: RoundedLineNote[];
  /** Stable deterministic hash of the pricing output for the Place Order price-change guard. */
  pricingHash: string;
}

export function isEventCurrentlyActive(event: ActiveEvent, nowEpochSec: number): boolean {
  if (!event.isActive) return false;
  if (event.startsAt !== null && nowEpochSec < event.startsAt) return false;
  if (event.endsAt !== null && nowEpochSec > event.endsAt) return false;
  return true;
}

export function doesEventApplyToLine(event: ActiveEvent, line: CartLineInput): boolean {
  if (event.scope === 'shop') return true;
  if (event.scope === 'category') return event.targetIds.includes(line.categoryId);
  if (event.scope === 'item') return event.targetIds.includes(line.refId);
  return false;
}

function resolveStackMode(events: ActiveEvent[], defaultStackMode: StackMode): StackMode {
  if (events.length === 0) return defaultStackMode;
  const first = events[0].stackMode;
  for (const ev of events) {
    if (ev.stackMode !== first) {
      return defaultStackMode;
    }
  }
  return first;
}

/**
 * Compute remaining price multiplier (0..1) for a list of percentages.
 * - highest_only: largest single % wins
 * - multiplicative: sequential (e.g. 20% + 20% => 0.8 * 0.8 = 0.64)
 */
export function computeRemainingFactor(percents: number[], stackMode: StackMode): number {
  if (percents.length === 0) return 1;
  const clamped = percents.map((p) => Math.max(0, Math.min(100, p)));
  if (clamped.some((p) => p >= 100)) return 0;

  if (stackMode === 'highest_only') {
    const maxPct = Math.max(...clamped);
    return 1 - maxPct / 100;
  }

  let factor = 1;
  for (const pct of clamped) {
    factor *= 1 - pct / 100;
  }
  return factor;
}

function applyFactorAndRound(
  original: ResourceMap,
  factor: number,
  bucket: 'mats' | 'fees',
  notes: RoundedLineNote[],
): ResourceMap {
  const out: ResourceMap = {};
  for (const [resource, total] of Object.entries(original)) {
    if (total <= 0) continue;
    if (factor === 0) {
      out[resource] = 0;
      continue;
    }
    const raw = total * factor;
    const ceiled = Math.ceil(raw);
    const finalAmount = Math.max(1, ceiled);
    out[resource] = finalAmount;
    if (raw !== finalAmount || (raw < 1 && finalAmount === 1)) {
      notes.push({
        resource,
        bucket,
        rawAfterDiscount: Number(raw.toFixed(4)),
        finalAmount,
        minOneApplied: raw > 0 && raw < 1 && finalAmount === 1,
      });
    }
  }
  return out;
}

function fnv1aHash(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function stableEntries(map: ResourceMap): Array<[string, number]> {
  return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
}

export function calculateOrderPricing(
  lines: CartLineInput[],
  events: ActiveEvent[],
  defaultStackMode: StackMode,
  nowEpochSec: number,
): PricingResult {
  const originalMats: ResourceMap = {};
  const originalFees: ResourceMap = {};
  const activeNow = events.filter((e) => isEventCurrentlyActive(e, nowEpochSec));

  for (const line of lines) {
    if (line.qty <= 0) continue;
    addResourceMaps(originalMats, line.unitMats, line.qty);
    addResourceMaps(originalFees, line.unitFees, line.qty);
  }

  // Collect matching events across cart lines (mixed-quality bundles ignore bundle-level discounts on fees)
  const matchingEventsMap = new Map<string, ActiveEvent>();
  for (const line of lines) {
    if (line.qty <= 0) continue;
    if (line.isMixedQualityBundle) continue;
    for (const ev of activeNow) {
      if (doesEventApplyToLine(ev, line)) {
        matchingEventsMap.set(ev.id, ev);
      }
    }
  }

  const matchingEvents = Array.from(matchingEventsMap.values());
  const stackModeUsed = resolveStackMode(matchingEvents, defaultStackMode);

  const matsPercents = matchingEvents
    .filter((e) => e.discountTarget === 'mats_only' || e.discountTarget === 'both')
    .map((e) => e.discountPercent);
  const feesPercents = matchingEvents
    .filter((e) => e.discountTarget === 'fees_only' || e.discountTarget === 'both')
    .map((e) => e.discountPercent);

  const effectiveMatsDiscountFactor = computeRemainingFactor(matsPercents, stackModeUsed);
  const effectiveFeesDiscountFactor = computeRemainingFactor(feesPercents, stackModeUsed);

  const roundingNotes: RoundedLineNote[] = [];
  const finalMats = applyFactorAndRound(
    originalMats,
    effectiveMatsDiscountFactor,
    'mats',
    roundingNotes,
  );
  const finalFees = applyFactorAndRound(
    originalFees,
    effectiveFeesDiscountFactor,
    'fees',
    roundingNotes,
  );

  const appliedDiscounts: AppliedDiscount[] = matchingEvents
    .map((e) => ({
      eventId: e.id,
      name: e.name,
      discountPercent: e.discountPercent,
      discountTarget: e.discountTarget,
      stackMode: e.stackMode,
    }))
    .sort((a, b) => a.eventId.localeCompare(b.eventId));

  const hashPayload = JSON.stringify({
    originalMats: stableEntries(originalMats),
    originalFees: stableEntries(originalFees),
    finalMats: stableEntries(finalMats),
    finalFees: stableEntries(finalFees),
    stackModeUsed,
    appliedDiscounts: appliedDiscounts.map((d) => [d.eventId, d.discountPercent, d.discountTarget]),
  });

  return {
    originalMats,
    originalFees,
    finalMats,
    finalFees,
    effectiveMatsDiscountFactor,
    effectiveFeesDiscountFactor,
    stackModeUsed,
    appliedDiscounts,
    roundingNotes,
    pricingHash: fnv1aHash(hashPayload),
  };
}
