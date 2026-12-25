import {
  adminAdjustCurrency,
  adminGrantAllCards,
  adminGrantCard,
} from '../db/admin';
import {
  getGuildAdminRoleIds,
  getGuildSettings,
  setGuildAdminRoles,
  setGuildDailyResetTime,
} from '../db/guild-settings';
import { isServerAdmin } from '../discord/permissions';
import { getAllCards } from '../game/cards';
import {
  buildAdminCardSelectResponse,
  buildAdminCurrencyForUserModal,
  buildAdminUserSelectResponse,
} from '../ui/admin-select';
import {
  buildAdminPanelResponse,
  buildAdminRolesSelectResponse,
  buildDailyResetModal,
} from '../ui/saves';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleAdminComponent(
  ctx: RouteContext
): Promise<Response> {
  const { env, interaction, guildId, customId } = ctx;
  const admin = await isServerAdmin(interaction, env.DB);
  if (!admin) {
    return ephemeralMessage(
      'You do not have server admin permission for this action.'
    );
  }
  const settings = await getGuildSettings(env.DB, guildId);

  if (customId === 'nav:admin') {
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc
      )
    );
  }
  if (customId === 'admin:set_reset_time') {
    return jsonResponse(
      buildDailyResetModal(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc
      )
    );
  }
  if (customId === 'admin:roles') {
    const roleIds = await getGuildAdminRoleIds(env.DB, guildId);
    return jsonResponse(buildAdminRolesSelectResponse(roleIds));
  }
  if (customId === 'admin:pick_roles') {
    const selectedRoles = interaction.data?.values ?? [];
    await setGuildAdminRoles(env.DB, guildId, selectedRoles);
    const note =
      selectedRoles.length > 0
        ? `✅ Saved RP Admin roles: ${selectedRoles.map((id) => `<@&${id}>`).join(', ')}`
        : '✅ Cleared custom RP Admin roles (Discord Administrators only).';
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc,
        note
      )
    );
  }
  if (customId === 'admin:currency') {
    return jsonResponse(
      buildAdminUserSelectResponse(
        'currency',
        'Adjust Coins / Essence',
        'Select a server member from the dropdown below:'
      )
    );
  }
  if (customId === 'admin:grant_card') {
    return jsonResponse(
      buildAdminUserSelectResponse(
        'card',
        'Grant Card',
        'Select a server member to grant a card to:'
      )
    );
  }
  if (customId === 'admin:grant_all_cards') {
    return jsonResponse(
      buildAdminUserSelectResponse(
        'all_cards',
        'Grant ALL Cards',
        'Select a server member to grant 1× of every card in `cardDB.json`:'
      )
    );
  }
  if (customId.startsWith('admin:pick_user:')) {
    const action = customId.split(':')[2] ?? '';
    const targetUserId = interaction.data?.values?.[0] ?? '';
    if (!targetUserId) {
      return ephemeralMessage('No user selected.');
    }
    if (action === 'currency') {
      return jsonResponse(buildAdminCurrencyForUserModal(targetUserId));
    }
    if (action === 'card') {
      return jsonResponse(buildAdminCardSelectResponse(targetUserId, 0));
    }
    if (action === 'all_cards') {
      const res = await adminGrantAllCards(env.DB, guildId, targetUserId, 1);
      return jsonResponse(
        buildAdminPanelResponse(
          settings.daily_reset_hour_utc,
          settings.daily_reset_minute_utc,
          `✅ Granted **1×** of all **${res.count}** cards to <@${targetUserId}> (**${res.saveName}**).`
        )
      );
    }
  }
  if (customId.startsWith('admin:card_page:')) {
    const parts = customId.split(':');
    const targetUserId = parts[2] ?? '';
    const page = Number.parseInt(parts[3] ?? '0', 10) || 0;
    return jsonResponse(buildAdminCardSelectResponse(targetUserId, page));
  }
  if (customId.startsWith('admin:pick_card:')) {
    const parts = customId.split(':');
    const targetUserId = parts[2] ?? '';
    const cardIndex = Number.parseInt(
      interaction.data?.values?.[0] ?? '-1',
      10
    );
    const card = getAllCards()[cardIndex];
    if (!card) {
      return ephemeralMessage('Card not found.');
    }
    const res = await adminGrantCard(
      env.DB,
      guildId,
      targetUserId,
      card.card_name,
      1
    );
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc,
        res.message
      )
    );
  }
  return ephemeralMessage(`Admin action \`${customId}\` is not yet implemented.`);
}

export async function handleAdminModal(
  ctx: RouteContext,
  rawValue: string
): Promise<Response> {
  const { env, interaction, guildId, user, customId } = ctx;
  const admin = await isServerAdmin(interaction, env.DB);
  if (!admin) {
    return ephemeralMessage(
      'You do not have server admin permission for this action.'
    );
  }

  if (customId === 'admin:modal_reset_time') {
    const match = rawValue.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) {
      return ephemeralMessage(
        '❌ Invalid format. Please enter time as `HH:MM` (e.g. `00:00` or `05:30`).'
      );
    }
    const hour = Number.parseInt(match[1], 10);
    const minute = Number.parseInt(match[2], 10);
    await setGuildDailyResetTime(env.DB, guildId, hour, minute);
    return jsonResponse(
      buildAdminPanelResponse(
        hour,
        minute,
        `✅ Daily reset time updated to **${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} UTC**.`
      )
    );
  }

  const fieldMap = new Map<string, string>();
  for (const row of interaction.data?.components ?? []) {
    for (const comp of row.components ?? []) {
      if (comp.custom_id && comp.value !== undefined) {
        fieldMap.set(comp.custom_id, comp.value.trim());
      }
    }
  }
  const targetUserId = fieldMap.get('target_user_id') || user.id;
  const settings = await getGuildSettings(env.DB, guildId);

  if (
    customId === 'admin:modal_currency' ||
    customId.startsWith('admin:modal_cur:')
  ) {
    const modalTargetId = customId.startsWith('admin:modal_cur:')
      ? customId.split(':')[2] ?? user.id
      : targetUserId;
    const currencyRaw = (fieldMap.get('currency') ?? 'evo_coins').toLowerCase();
    const currency =
      currencyRaw.includes('primal') || currencyRaw.includes('essence')
        ? 'primal_essence'
        : 'evo_coins';
    const amount = Number.parseInt(fieldMap.get('amount') ?? '0', 10);
    if (!Number.isFinite(amount) || amount === 0) {
      return ephemeralMessage('❌ Amount must be a non-zero integer.');
    }
    const res = await adminAdjustCurrency(
      env.DB,
      guildId,
      modalTargetId,
      currency,
      amount
    );
    const label = currency === 'evo_coins' ? 'Evo Coins' : 'Primal Essence';
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc,
        `✅ Updated <@${modalTargetId}> (**${res.saveName}**): **${amount > 0 ? `+${amount}` : amount} ${label}** → New balance: **${res.newBalance.toLocaleString()}**`
      )
    );
  }

  if (customId === 'admin:modal_grant_card') {
    const cardName = fieldMap.get('card_name') ?? '';
    const qty = Number.parseInt(fieldMap.get('quantity') ?? '1', 10) || 1;
    const res = await adminGrantCard(
      env.DB,
      guildId,
      targetUserId,
      cardName,
      qty
    );
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc,
        res.message
      )
    );
  }

  if (customId === 'admin:modal_grant_all_cards') {
    const qty = Number.parseInt(fieldMap.get('quantity') ?? '1', 10) || 1;
    const res = await adminGrantAllCards(env.DB, guildId, targetUserId, qty);
    return jsonResponse(
      buildAdminPanelResponse(
        settings.daily_reset_hour_utc,
        settings.daily_reset_minute_utc,
        `✅ Granted **${qty}×** of all **${res.count}** cards to <@${targetUserId}> (**${res.saveName}**).`
      )
    );
  }
  return ephemeralMessage(`Admin modal \`${customId}\` is not yet implemented.`);
}
