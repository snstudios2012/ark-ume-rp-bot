const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Legendary Chibi Free Reroll recharge rule:
 * - Max rerolls = owned Legendary Chibi licenses count.
 * - Recharges 1 reroll every 3 days (72 hours), never below 0 used.
 */
export function calculateRechargedRerollsUsed(
  legendaryCount: number,
  currentUsed: number,
  lastRechargeIso: string | null,
  now: Date = new Date()
): { nextUsed: number; recharged: number; nextRechargeIso: string | null } {
  const clampedUsed = Math.max(0, Math.min(currentUsed, legendaryCount));
  if (clampedUsed === 0 || legendaryCount <= 0) {
    return { nextUsed: 0, recharged: 0, nextRechargeIso: null };
  }

  if (!lastRechargeIso) {
    const nextIso = new Date(now.getTime() + THREE_DAYS_MS).toISOString();
    return { nextUsed: clampedUsed, recharged: 0, nextRechargeIso: nextIso };
  }

  const elapsed = now.getTime() - new Date(lastRechargeIso).getTime();
  if (elapsed < THREE_DAYS_MS) {
    const nextIso = new Date(
      new Date(lastRechargeIso).getTime() + THREE_DAYS_MS
    ).toISOString();
    return { nextUsed: clampedUsed, recharged: 0, nextRechargeIso: nextIso };
  }

  const ticks = Math.floor(elapsed / THREE_DAYS_MS);
  const recharged = Math.min(clampedUsed, ticks);
  const nextUsed = clampedUsed - recharged;
  const nextRechargeIso =
    nextUsed > 0
      ? new Date(
          new Date(lastRechargeIso).getTime() + (ticks + 1) * THREE_DAYS_MS
        ).toISOString()
      : null;

  return { nextUsed, recharged, nextRechargeIso };
}
