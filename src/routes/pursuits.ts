import { getGuildSettings } from '../db/guild-settings';
import { getOwnedChibiIds } from '../db/licenses';
import {
  completeDailyPursuit,
  completeRegularPursuit,
  completeWeeklyPursuit,
  getCompletedPursuitKeys,
} from '../db/pursuits';
import { getOrCreateDefaultSave } from '../db/saves';
import { calculateChibiPassives } from '../game/chibi-passives';
import {
  getAlternativeDailyPursuit,
  getRegularPursuitById,
  getRegularPursuitCategories,
  getRegularPursuits,
  getTodaysDailyPursuit,
  getUtcWeekKey,
  getWeeklyPursuit,
} from '../game/pursuits';
import { calculateRechargedRerollsUsed } from '../game/rerolls';
import { buildConfirmResponse } from '../ui/confirm';
import {
  buildPursuitsHubResponse,
  buildRegularPursuitsResponse,
} from '../ui/pursuits';
import { getCurrentResetDateKey, getNextResetIso } from '../ui/time';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handlePursuitsComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'nav:pursuits') {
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
    const weekKey = getUtcWeekKey();
    const [completed, chibiIds] = await Promise.all([
      getCompletedPursuitKeys(env.DB, save.save_id),
      getOwnedChibiIds(env.DB, save.save_id),
    ]);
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
    const regulars = getRegularPursuits();
    const regularCompletedCount = regulars.filter((p) =>
      completed.has(`regular:${p.pursuit_id}`)
    ).length;
    return jsonResponse(
      buildPursuitsHubResponse({
        daily: getTodaysDailyPursuit(),
        dailyDone: completed.has(`daily:${today}`),
        weekly: getWeeklyPursuit(),
        weeklyDone: completed.has(`weekly:${weekKey}`),
        regularCompletedCount,
        regularTotalCount: regulars.length,
        nextResetIso,
        freeRerollsLeft,
      })
    );
  }

  if (customId === 'pursuit:daily_reroll') {
    return jsonResponse(
      buildConfirmResponse({
        title: 'Confirm Daily Pursuit Reroll',
        description:
          "Use **1 Legendary Chibi Free Reroll** to roll a different Today's Daily Pursuit?",
        confirmLabel: 'Confirm Reroll',
        confirmCustomId: 'pursuit:daily_reroll_ok',
        cancelCustomId: 'nav:pursuits',
      })
    );
  }

  if (customId === 'pursuit:daily_reroll_ok') {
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
    const currentDaily = getTodaysDailyPursuit();
    const newDaily = getAlternativeDailyPursuit(
      currentDaily?.pursuit_name ?? ''
    );
    await env.DB
      .prepare(
        `UPDATE saves
         SET free_rerolls_used = ?1,
             last_reroll_recharge_at = COALESCE(last_reroll_recharge_at, ?2),
             updated_at = datetime('now')
         WHERE save_id = ?3`
      )
      .bind(recharged.nextUsed + 1, new Date().toISOString(), save.save_id)
      .run();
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
    const weekKey = getUtcWeekKey();
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    const regulars = getRegularPursuits();
    return jsonResponse(
      buildPursuitsHubResponse({
        daily: newDaily,
        dailyDone: completed.has(`daily:${today}`),
        weekly: getWeeklyPursuit(),
        weeklyDone: completed.has(`weekly:${weekKey}`),
        regularCompletedCount: regulars.filter((p) =>
          completed.has(`regular:${p.pursuit_id}`)
        ).length,
        regularTotalCount: regulars.length,
        nextResetIso,
        freeRerollsLeft: left - 1,
        note: `🎲 **Free Reroll used!** New Daily Pursuit rolled. (${left - 1} left)`,
      })
    );
  }

  if (customId === 'pursuit:daily_complete') {
    const [save, settings] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      getGuildSettings(env.DB, guildId),
    ]);
    const daily = getTodaysDailyPursuit();
    if (!daily) {
      return ephemeralMessage('No daily pursuit scheduled for today.');
    }
    const result = await completeDailyPursuit(env.DB, save, daily);
    const notes: string[] = [];
    if (result.alreadyCompleted) {
      notes.push('ℹ️ Already completed today.');
    } else {
      notes.push(
        `✅ Completed Daily Pursuit! **+${result.coinsEarned} Evo Coins**` +
          (result.cardReward ? ` + **${result.cardReward}**` : '')
      );
      if (result.usedStreakShield) {
        notes.push('🛡️ A **Streak Shield** was consumed to save your streak!');
      }
      if (result.multiplierUpgraded) {
        notes.push(
          `🎉 **Streak Multiplier Upgraded** to **${result.newMultiplier}×**!`
        );
      }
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
    const weekKey = getUtcWeekKey();
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    const regulars = getRegularPursuits();
    return jsonResponse(
      buildPursuitsHubResponse({
        daily,
        dailyDone: completed.has(`daily:${today}`),
        weekly: getWeeklyPursuit(),
        weeklyDone: completed.has(`weekly:${weekKey}`),
        regularCompletedCount: regulars.filter((p) =>
          completed.has(`regular:${p.pursuit_id}`)
        ).length,
        regularTotalCount: regulars.length,
        nextResetIso,
        note: notes.join('\n'),
      })
    );
  }

  if (customId === 'pursuit:weekly_complete') {
    const [save, settings] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      getGuildSettings(env.DB, guildId),
    ]);
    const result = await completeWeeklyPursuit(env.DB, save.save_id);
    const note = result.alreadyCompleted
      ? 'ℹ️ Weekly pursuit already completed this week.'
      : `✅ Completed Weekly Pursuit! Received **${result.cardReward}**.`;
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
    const weekKey = getUtcWeekKey();
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    const regulars = getRegularPursuits();
    return jsonResponse(
      buildPursuitsHubResponse({
        daily: getTodaysDailyPursuit(),
        dailyDone: completed.has(`daily:${today}`),
        weekly: getWeeklyPursuit(),
        weeklyDone: completed.has(`weekly:${weekKey}`),
        regularCompletedCount: regulars.filter((p) =>
          completed.has(`regular:${p.pursuit_id}`)
        ).length,
        regularTotalCount: regulars.length,
        nextResetIso,
        note,
      })
    );
  }

  if (customId.startsWith('pursuit:regular:')) {
    const page = Number.parseInt(customId.split(':')[2] ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    return jsonResponse(
      buildRegularPursuitsResponse(
        getRegularPursuits(),
        completed,
        page,
        undefined,
        'active',
        'ALL',
        getRegularPursuitCategories()
      )
    );
  }

  if (customId.startsWith('pursuit:reg:')) {
    const parts = customId.split(':');
    const mode: 'active' | 'done' = parts[2] === 'done' ? 'done' : 'active';
    const category = parts[3] ?? 'ALL';
    const page = Number.parseInt(parts[4] ?? '0', 10) || 0;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    return jsonResponse(
      buildRegularPursuitsResponse(
        getRegularPursuits(),
        completed,
        page,
        undefined,
        mode,
        category,
        getRegularPursuitCategories()
      )
    );
  }

  if (customId.startsWith('pursuit:reg_cat:')) {
    const mode: 'active' | 'done' =
      customId.split(':')[2] === 'done' ? 'done' : 'active';
    const category = interaction.data?.values?.[0] ?? 'ALL';
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    return jsonResponse(
      buildRegularPursuitsResponse(
        getRegularPursuits(),
        completed,
        0,
        undefined,
        mode,
        category,
        getRegularPursuitCategories()
      )
    );
  }

  if (customId.startsWith('pursuit:reg_done:')) {
    const parts = customId.split(':');
    const pursuitId = parts[2] ?? '';
    const mode: 'active' | 'done' = parts[3] === 'done' ? 'done' : 'active';
    const category = parts[4] ?? 'ALL';
    const page = Number.parseInt(parts[5] ?? '0', 10) || 0;
    const pursuit = getRegularPursuitById(pursuitId);
    if (!pursuit) {
      return ephemeralMessage('Pursuit not found.');
    }
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const result = await completeRegularPursuit(env.DB, save.save_id, pursuit);
    const note = result.alreadyCompleted
      ? `ℹ️ **${pursuitId}** was already completed.`
      : `✅ Claimed **${pursuitId}**: **+${result.coinsEarned} Evo Coins**${result.cardReward ? ` + **${result.cardReward}**` : ''}`;
    const completed = await getCompletedPursuitKeys(env.DB, save.save_id);
    return jsonResponse(
      buildRegularPursuitsResponse(
        getRegularPursuits(),
        completed,
        page,
        note,
        mode,
        category,
        getRegularPursuitCategories()
      )
    );
  }

  return null;
}
