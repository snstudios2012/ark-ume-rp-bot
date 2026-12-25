import {
  createSave,
  deleteSave,
  getOrCreateDefaultSave,
  getSaves,
  renameSave,
  resetSave,
  switchActiveSave,
} from '../db/saves';
import { isServerAdmin } from '../discord/permissions';
import {
  buildDeleteConfirmResponse,
  buildResetConfirmResponse,
  buildSaveNameModal,
  buildSavesResponse,
} from '../ui/saves';
import { buildSettingsResponse } from '../ui/settings';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleSavesComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, interaction, guildId, user, customId } = ctx;

  if (customId === 'nav:settings') {
    const [save, admin] = await Promise.all([
      getOrCreateDefaultSave(env.DB, guildId, user.id),
      isServerAdmin(interaction, env.DB),
    ]);
    return jsonResponse(buildSettingsResponse(save, admin));
  }

  if (customId === 'nav:saves') {
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  if (customId === 'save:switch_select') {
    const selectedSaveId = interaction.data?.values?.[0];
    if (!selectedSaveId) {
      return ephemeralMessage('No save slot selected.');
    }
    await switchActiveSave(env.DB, guildId, user.id, selectedSaveId);
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  if (customId.startsWith('save:create:')) {
    const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
    return jsonResponse(
      buildSaveNameModal(
        `modal:save_create:${slotNumber}`,
        `Create Save Slot ${slotNumber}`
      )
    );
  }

  if (customId.startsWith('save:rename:')) {
    const saveId = customId.split(':')[2] ?? '';
    const saves = await getSaves(env.DB, guildId, user.id);
    const target = saves.find((s) => s.save_id === saveId);
    if (!target) {
      return ephemeralMessage('Save slot not found.');
    }
    return jsonResponse(
      buildSaveNameModal(
        `modal:save_rename:${saveId}`,
        `Rename Slot ${target.slot_number}`,
        target.name
      )
    );
  }

  if (customId.startsWith('save:del_ask:')) {
    const saveId = customId.split(':')[2] ?? '';
    const saves = await getSaves(env.DB, guildId, user.id);
    const target = saves.find((s) => s.save_id === saveId);
    if (!target) {
      return ephemeralMessage('Save slot not found.');
    }
    return jsonResponse(buildDeleteConfirmResponse(target));
  }

  if (customId.startsWith('save:del_confirm:')) {
    const saveId = customId.split(':')[2] ?? '';
    await deleteSave(env.DB, guildId, user.id, saveId);
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  if (customId.startsWith('save:reset_ask:')) {
    const saveId = customId.split(':')[2] ?? '';
    const saves = await getSaves(env.DB, guildId, user.id);
    const target = saves.find((s) => s.save_id === saveId);
    if (!target) {
      return ephemeralMessage('Save slot not found.');
    }
    return jsonResponse(buildResetConfirmResponse(target));
  }

  if (customId.startsWith('save:reset_confirm:')) {
    const saveId = customId.split(':')[2] ?? '';
    await resetSave(env.DB, guildId, user.id, saveId);
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  return null;
}

export async function handleSavesModal(
  ctx: RouteContext,
  rawValue: string
): Promise<Response | null> {
  const { env, guildId, user, customId } = ctx;

  if (customId.startsWith('modal:save_create:')) {
    const slotNumber = Number.parseInt(customId.split(':')[2] ?? '', 10);
    await createSave(env.DB, guildId, user.id, slotNumber, rawValue);
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  if (customId.startsWith('modal:save_rename:')) {
    const saveId = customId.split(':')[2] ?? '';
    await renameSave(env.DB, guildId, user.id, saveId, rawValue);
    const saves = await getSaves(env.DB, guildId, user.id);
    return jsonResponse(buildSavesResponse(saves, 7));
  }

  return null;
}
