import {
  completeStarterDraftRoll,
  getStarterDraftRoll,
  saveStarterDraftRoll,
  unlockLicenses,
} from '../db/licenses';
import {
  getOrCreateDefaultSave,
  setSaveDifficulty,
  updateStarterKit,
} from '../db/saves';
import { addCodeVaultEntry } from '../db/vault';
import { isServerAdmin } from '../discord/permissions';
import {
  getTameById,
  rollStarterDraftOptions,
  type TameEntry,
} from '../game/starter-draft';
import {
  getStarterMaps,
  getStarterTameById,
  getStitchedStarterKitCode,
  MAX_STARTER_REROLLS,
  rollStarterTame,
} from '../game/starter-kit';
import { buildDashboardResponse } from '../ui/dashboard';
import {
  buildDifficultyModal,
  buildStarterDraftResponse,
  buildStarterKitCodesResponse,
  buildStarterKitDenyConfirmResponse,
  buildStarterKitMapSelectResponse,
  buildStarterKitOfferResponse,
  buildStarterKitRollResponse,
} from '../ui/onboarding';
import { buildRawCodeCopyResponse } from '../ui/vault';
import { buildConfirmResponse } from '../ui/confirm';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleOnboardingComponent(
  ctx: RouteContext,
  displayName: string
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'onboard:difficulty') {
    return jsonResponse(buildDifficultyModal());
  }

  if (customId === 'onboard:kit_open') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state === 'denied') {
      return ephemeralMessage(
        'Starter Kit was denied and is permanently unavailable for this save slot.'
      );
    }
    if (save.starter_kit_tame_id) {
      return jsonResponse(buildStarterKitRollResponse(save));
    }
    if (save.starter_kit_state === 'accepted') {
      return jsonResponse(buildStarterKitMapSelectResponse());
    }
    return jsonResponse(buildStarterKitOfferResponse(save));
  }

  if (customId === 'onboard:kit_accept') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state === 'denied') {
      return ephemeralMessage(
        'Starter Kit was denied and is permanently unavailable for this save slot.'
      );
    }
    await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
      state: 'accepted',
    });
    return jsonResponse(buildStarterKitMapSelectResponse());
  }

  if (customId === 'onboard:kit_deny_ask') {
    return jsonResponse(buildStarterKitDenyConfirmResponse());
  }

  if (customId === 'onboard:kit_deny_confirm') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
      state: 'denied',
    });
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const admin = await isServerAdmin(interaction, env.DB);
    return jsonResponse(buildDashboardResponse(updated, displayName, admin, 7));
  }

  if (customId === 'onboard:kit_map') {
    const selected = interaction.data?.values?.[0] ?? 'random';
    const maps = getStarterMaps();
    const mapId =
      selected === 'random'
        ? maps[Math.floor(Math.random() * maps.length)].id
        : selected;
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const tame = rollStarterTame(mapId);
    await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
      state: 'accepted',
      mapId,
      rerollsUsed: 0,
      tameId: tame.id,
    });
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    return jsonResponse(buildStarterKitRollResponse(updated));
  }

  if (customId === 'onboard:kit_reroll') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_rerolls_used >= MAX_STARTER_REROLLS) {
      return ephemeralMessage(
        `No rerolls left (max ${MAX_STARTER_REROLLS}).`
      );
    }
    const left = MAX_STARTER_REROLLS - save.starter_kit_rerolls_used;
    return jsonResponse(
      buildConfirmResponse({
        title: 'Confirm Starter Kit Reroll',
        description: `Use **1 Starter Kit Reroll** (${left} left)? Your current rolled tame will be replaced.`,
        confirmLabel: 'Confirm Reroll',
        confirmCustomId: 'onboard:kit_reroll_ok',
        cancelCustomId: 'onboard:kit_open',
      })
    );
  }

  if (customId === 'onboard:kit_reroll_ok') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_rerolls_used >= MAX_STARTER_REROLLS) {
      return ephemeralMessage(
        `No rerolls left (max ${MAX_STARTER_REROLLS}).`
      );
    }
    if (!save.starter_kit_map_id) {
      return jsonResponse(buildStarterKitMapSelectResponse());
    }
    const tame = rollStarterTame(
      save.starter_kit_map_id,
      save.starter_kit_tame_id
    );
    await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
      state: 'accepted',
      mapId: save.starter_kit_map_id,
      rerollsUsed: save.starter_kit_rerolls_used + 1,
      tameId: tame.id,
    });
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    return jsonResponse(buildStarterKitRollResponse(updated));
  }

  if (customId === 'onboard:kit_copy') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state !== 'completed') {
      return ephemeralMessage(
        'You must claim your Starter Kit before copying the spawn code.'
      );
    }
    const tame = save.starter_kit_tame_id
      ? getStarterTameById(save.starter_kit_tame_id)
      : undefined;
    const stitched = getStitchedStarterKitCode(
      save.difficulty_value ?? 1,
      tame
    );
    return jsonResponse(buildRawCodeCopyResponse(stitched));
  }

  if (customId === 'onboard:kit_codes') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state !== 'completed') {
      return ephemeralMessage(
        'You must claim your Starter Kit before viewing the spawn codes.'
      );
    }
    return jsonResponse(buildStarterKitCodesResponse(save, 4));
  }

  if (customId === 'onboard:kit_claim') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state === 'denied') {
      return ephemeralMessage(
        'Starter Kit was denied and is permanently unavailable for this save slot.'
      );
    }
    const tame = save.starter_kit_tame_id
      ? getStarterTameById(save.starter_kit_tame_id)
      : undefined;
    return jsonResponse(
      buildConfirmResponse({
        title: 'Confirm Starter Kit Claim',
        description:
          `Claim your Starter Kit${tame ? ` with **${tame.name}**` : ''}?\n` +
          `This permanently locks in your starter tame and sends the spawn codes to your **Code Vault**.`,
        confirmLabel: 'Confirm Claim',
        confirmCustomId: 'onboard:kit_claim_ok',
        cancelCustomId: 'onboard:kit_open',
      })
    );
  }

  if (customId === 'onboard:kit_claim_ok') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_kit_state === 'denied') {
      return ephemeralMessage(
        'Starter Kit was denied and is permanently unavailable for this save slot.'
      );
    }
    if (save.starter_kit_tame_id) {
      await unlockLicenses(env.DB, save.save_id, 'tame', [
        save.starter_kit_tame_id,
      ]);
    }
    await updateStarterKit(env.DB, guildId, user.id, save.save_id, {
      state: 'completed',
      mapId: save.starter_kit_map_id,
      rerollsUsed: save.starter_kit_rerolls_used,
      tameId: save.starter_kit_tame_id,
    });
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const tame = updated.starter_kit_tame_id
      ? getStarterTameById(updated.starter_kit_tame_id)
      : undefined;
    const stitched = getStitchedStarterKitCode(
      updated.difficulty_value ?? 1,
      tame
    );
    await addCodeVaultEntry(
      env.DB,
      updated.save_id,
      `Starter Kit${tame ? ` (${tame.name})` : ''}`,
      stitched
    );
    return jsonResponse(buildStarterKitCodesResponse(updated, 7));
  }

  if (customId === 'onboard:draft_open') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_draft_completed === 1) {
      return ephemeralMessage(
        'You already completed the Starter Draft Roll for this save.'
      );
    }
    let existing = await getStarterDraftRoll(env.DB, save.save_id);
    if (!existing) {
      const rolled = rollStarterDraftOptions(25);
      const optionIds = rolled.map((t) => t.id);
      await saveStarterDraftRoll(env.DB, save.save_id, optionIds);
      existing = { optionIds, pickedIds: [] };
    }
    const options = existing.optionIds
      .map((id) => getTameById(id))
      .filter((t): t is TameEntry => Boolean(t));
    return jsonResponse(buildStarterDraftResponse(options));
  }

  if (customId === 'onboard:draft_pick') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    if (save.starter_draft_completed === 1) {
      return ephemeralMessage(
        'Starter Draft Roll is already completed for this save.'
      );
    }
    const picked = interaction.data?.values ?? [];
    if (picked.length !== 5) {
      return ephemeralMessage('Please select exactly 5 tame licenses.');
    }
    await completeStarterDraftRoll(env.DB, save.save_id, picked);
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const admin = await isServerAdmin(interaction, env.DB);
    return jsonResponse(buildDashboardResponse(updated, displayName, admin, 7));
  }

  return null;
}

export async function handleOnboardingModal(
  ctx: RouteContext,
  rawValue: string,
  displayName: string
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'modal:set_difficulty') {
    const parsed = Number.parseFloat(rawValue.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return ephemeralMessage(
        '❌ Difficulty value must be a positive number (e.g. 5).'
      );
    }
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    await setSaveDifficulty(env.DB, guildId, user.id, save.save_id, parsed);
    const updated = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const admin = await isServerAdmin(interaction, env.DB);
    return jsonResponse(buildDashboardResponse(updated, displayName, admin, 7));
  }

  return null;
}
