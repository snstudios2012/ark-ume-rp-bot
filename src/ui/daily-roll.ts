import type { DailyDraftRollState } from '../db/daily-draft';
import { getChibiById } from '../game/daily-draft';
import { getTameById } from '../game/starter-draft';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';
import { formatLocalTimestamp, getNextUtcMidnightIso } from './time';

export function buildDailyRollResponse(
  state: DailyDraftRollState,
  responseType: 4 | 7 = 7,
  resultNote?: string,
  nextResetIso: string = getNextUtcMidnightIso(),
  freeRerollsLeft = 0
) {
  const tameOptions = state.tameOptionIds
    .map((id) => getTameById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const chibiOptions = state.chibiOptionIds
    .map((id) => getChibiById(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const tamesDone = state.tamePickedIds.length >= 2;
  const chibisDone = state.chibiPickedIds.length >= 2;

  const lines = [
    `## 🎲 Daily License Draft Roll`,
    `Pick **2 Tames** and **2 Chibis** (duplicates auto-shatter into **Primal Essence**!).`,
    `Next reset: ${formatLocalTimestamp(nextResetIso, 'f')} (${formatLocalTimestamp(nextResetIso, 'R')})`,
    tamesDone
      ? `✅ **Tames:** Picked (${state.tamePickedIds.length}/2)`
      : `⏳ **Tames:** Choose 2 from 5 options below`,
    chibisDone
      ? `✅ **Chibis:** Picked (${state.chibiPickedIds.length}/2)`
      : `⏳ **Chibis:** Choose 2 from 5 options below`,
  ];

  if (resultNote) {
    lines.push('', resultNote);
  }

  if (state.completed) {
    lines.push(
      '',
      `*Come back ${formatLocalTimestamp(nextResetIso, 'R')} for your next free roll!*`
    );
  }

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content: lines.join('\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (!tamesDone && tameOptions.length > 0) {
    containerComponents.push({
      type: 1,
      components: [
        {
          type: 3, // StringSelect
          custom_id: 'daily:pick_tames',
          placeholder: 'Pick 2 Tame licenses (5th is Featured)...',
          min_values: 2,
          max_values: 2,
          options: tameOptions.map((t, idx) => ({
            label: `${t.name}${idx === tameOptions.length - 1 ? ' ★' : ''}`.slice(0, 100),
            value: t.id,
            description: `${idx === tameOptions.length - 1 ? 'Global Featured • ' : ''}${t.gameStage} • Rarity ${t.rarity}`.slice(0, 100),
          })),
        },
      ],
    });
  }

  if (!chibisDone && chibiOptions.length > 0) {
    containerComponents.push({
      type: 1,
      components: [
        {
          type: 3, // StringSelect
          custom_id: 'daily:pick_chibis',
          placeholder: 'Pick 2 Chibi licenses (5th is Featured)...',
          min_values: 2,
          max_values: 2,
          options: chibiOptions.map((c, idx) => ({
            label: `${c.name}${idx === chibiOptions.length - 1 ? ' ★' : ''}`.slice(0, 100),
            value: c.id,
            description: `${idx === chibiOptions.length - 1 ? 'Global Featured • ' : ''}${c.rarity}`.slice(0, 100),
          })),
        },
      ],
    });
  }

  const bottomButtons: Array<Record<string, unknown>> = [];
  if (!state.completed && freeRerollsLeft > 0) {
    bottomButtons.push({
      type: 2,
      style: 3,
      label: `Free Reroll (${freeRerollsLeft} left)`,
      custom_id: 'daily:reroll',
    });
  }
  bottomButtons.push({
    type: 2,
    style: 1,
    label: '← Back to Dashboard',
    custom_id: 'nav:dashboard',
  });

  containerComponents.push({
    type: 1,
    components: bottomButtons,
  });

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: state.completed ? 0x2ecc71 : 0xf1c40f,
          components: containerComponents,
        },
      ],
    },
  };
}
