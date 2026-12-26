import {
  claimDailyDraftPicks,
  getDailyDraftRoll,
  saveDailyDraftRoll,
} from '../db/daily-draft';
import { getGuildSettings } from '../db/guild-settings';
import { getOwnedChibiIds } from '../db/licenses';
import { getOrCreateDefaultSave } from '../db/saves';
import { calculateChibiPassives } from '../game/chibi-passives';
import { rollDailyDraftOptions } from '../game/daily-draft';
import { calculateRechargedRerollsUsed } from '../game/rerolls';
import { buildConfirmResponse } from '../ui/confirm';
import { buildDailyRollResponse } from '../ui/daily-roll';
import { getCurrentResetDateKey, getNextResetIso } from '../ui/time';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleDailyComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'nav:daily_roll') {
    const [save, settings] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      getGuildSettings(env.DB, guildId),
    ]);
    const today = getCurrentResetDateKey(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    const nextResetIso = getNextResetIso(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    let state = await getDailyDraftRoll(env.DB, save.save_id, today);
    if (!state) {
      const { tameOptions, chibiOptions } = rollDailyDraftOptions(today);
      await saveDailyDraftRoll(
        env.DB,
        save.save_id,
        today,
        tameOptions.map((t) => t.id),
        chibiOptions.map((c) => c.id)
      );
      state = await getDailyDraftRoll(env.DB, save.save_id, today);
    }
    if (!state) {
      return ephemeralMessage('Failed to load daily roll.');
    }
    const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
    const passives = calculateChibiPassives(chibiIds, 0, 0);
    const recharged = calculateRechargedRerollsUsed(
      passives.legendaryCount,
      save.free_rerolls_used,
      save.last_reroll_recharge_at
    );
    const freeRerollsLeft = Math.max(
      0,
      passives.legendaryCount - recharged.nextUsed
    );
    return jsonResponse(
      buildDailyRollResponse(state, 7, undefined, nextResetIso, freeRerollsLeft)
    );
  }

  if (customId === 'daily:pick_tames' || customId === 'daily:pick_chibis') {
    const [save, settings] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      getGuildSettings(env.DB, guildId),
    ]);
    const today = getCurrentResetDateKey(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    const nextResetIso = getNextResetIso(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    const state = await getDailyDraftRoll(env.DB, save.save_id, today);
    if (!state) {
      return ephemeralMessage('Daily roll expired. Re-open Daily Roll.');
    }
    const picked = interaction.data?.values ?? [];
    if (picked.length !== 2) {
      return ephemeralMessage('Please select exactly 2 licenses.');
    }
    const licenseType = customId === 'daily:pick_tames' ? 'tame' : 'chibi';
    const result = await claimDailyDraftPicks(
      env.DB,
      save.save_id,
      today,
      licenseType,
      picked
    );
    const notes: string[] = [];
    if (result.unlockedNames.length > 0) {
      notes.push(`🆕 Unlocked: **${result.unlockedNames.join(', ')}**`);
    }
    if (result.shattered.length > 0) {
      const shatterText = result.shattered
        .map((s) => `${s.name} (+${s.essence} Essence)`)
        .join(', ');
      notes.push(`✨ Auto-Shattered: **${shatterText}**`);
    }
    const updated = await getDailyDraftRoll(env.DB, save.save_id, today);
    if (!updated) {
      return ephemeralMessage('Daily roll updated.');
    }
    return jsonResponse(
      buildDailyRollResponse(updated, 7, notes.join('\n'), nextResetIso)
    );
  }

  if (customId === 'daily:reroll') {
    return jsonResponse(
      buildConfirmResponse({
        title: 'Confirm Daily Roll Reroll',
        description:
          'Use **1 Legendary Chibi Free Reroll** to roll a brand-new set of 5 Tames and 5 Chibis?',
        confirmLabel: 'Confirm Reroll',
        confirmCustomId: 'daily:reroll_ok',
        cancelCustomId: 'nav:daily_roll',
      })
    );
  }

  if (customId === 'daily:reroll_ok') {
    const [save, settings] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      getGuildSettings(env.DB, guildId),
    ]);
    const chibiIds = await getOwnedChibiIds(env.DB, save.save_id);
    const passives = calculateChibiPassives(chibiIds, 0, 0);
    const recharged = calculateRechargedRerollsUsed(
      passives.legendaryCount,
      save.free_rerolls_used,
      save.last_reroll_recharge_at
    );
    const left = Math.max(0, passives.legendaryCount - recharged.nextUsed);
    if (left <= 0) {
      return ephemeralMessage('No Legendary Chibi free rerolls available.');
    }
    const today = getCurrentResetDateKey(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    const nextResetIso = getNextResetIso(
      new Date(),
      settings.daily_reset_hour_utc,
      settings.daily_reset_minute_utc
    );
    const { tameOptions, chibiOptions } = rollDailyDraftOptions(today);
    await env.DB.batch([
      env.DB
        .prepare(
          `UPDATE saves
           SET free_rerolls_used = ?1,
               last_reroll_recharge_at = COALESCE(last_reroll_recharge_at, ?2),
               updated_at = datetime('now')
           WHERE save_id = ?3`
        )
        .bind(recharged.nextUsed + 1, new Date().toISOString(), save.save_id),
      env.DB
        .prepare(
          `INSERT OR REPLACE INTO daily_draft_rolls
             (save_id, roll_date, tame_option_ids_json, chibi_option_ids_json,
              tame_picked_ids_json, chibi_picked_ids_json, completed)
           VALUES (?1, ?2, ?3, ?4, '[]', '[]', 0)`
        )
        .bind(
          save.save_id,
          today,
          JSON.stringify(tameOptions.map((t) => t.id)),
          JSON.stringify(chibiOptions.map((c) => c.id))
        ),
    ]);
    const updated = await getDailyDraftRoll(env.DB, save.save_id, today);
    if (!updated) {
      return ephemeralMessage('Failed to reroll daily draft.');
    }
    return jsonResponse(
      buildDailyRollResponse(
        updated,
        7,
        `🎲 **Free Reroll used!** (${left - 1} left)`,
        nextResetIso,
        left - 1
      )
    );
  }

  return null;
}
