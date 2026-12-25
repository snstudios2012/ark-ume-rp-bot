import type { SaveSlot } from '../db/saves';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';
import {
  formatLocalTimestamp,
  formatResetTimeLabel,
  getNextResetIso,
} from './time';

export function buildSavesResponse(saves: SaveSlot[], responseType: 4 | 7 = 7) {
  const slotMap = new Map<number, SaveSlot>();
  for (const s of saves) {
    slotMap.set(s.slot_number, s);
  }

  const slotLines: string[] = [];
  const createButtons: Array<Record<string, unknown>> = [];
  const switchOptions: Array<Record<string, unknown>> = [];
  const renameButtons: Array<Record<string, unknown>> = [];
  const resetButtons: Array<Record<string, unknown>> = [];
  const deleteButtons: Array<Record<string, unknown>> = [];

  for (let slot = 1; slot <= 3; slot++) {
    const s = slotMap.get(slot);
    if (s) {
      const activeTag = s.is_active === 1 ? ' ✅ **(Active)**' : '';
      slotLines.push(
        `**Slot ${slot}:** *${s.name}*${activeTag}\n` +
          `└ Coins: ${s.evo_coins.toLocaleString()} | Essence: ${s.primal_essence.toLocaleString()} | Streak: ${s.streak} 🔥`
      );
      switchOptions.push({
        label: `Slot ${slot}: ${s.name}`,
        value: s.save_id,
        description: s.is_active === 1 ? 'Currently active' : 'Switch to this save',
        default: s.is_active === 1,
      });
      renameButtons.push({
        type: 2,
        style: 2,
        label: `Rename #${slot}`,
        custom_id: `save:rename:${s.save_id}`,
      });
      resetButtons.push({
        type: 2,
        style: 2,
        label: `Reset #${slot}`,
        custom_id: `save:reset_ask:${s.save_id}`,
      });
      deleteButtons.push({
        type: 2,
        style: 4,
        label: `Delete #${slot}`,
        custom_id: `save:del_ask:${s.save_id}`,
      });
    } else {
      slotLines.push(`**Slot ${slot}:** *Empty*`);
      createButtons.push({
        type: 2,
        style: 3, // Success
        label: `Create Slot ${slot}`,
        custom_id: `save:create:${slot}`,
      });
    }
  }

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content: `## 💾 Save Slots (Max 3)\nManage your isolated survivor saves for this server.`,
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 10,
      content: slotLines.join('\n\n'),
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (switchOptions.length > 0) {
    containerComponents.push({
      type: 1,
      components: [
        {
          type: 3, // StringSelect
          custom_id: 'save:switch_select',
          placeholder: 'Select active save slot...',
          options: switchOptions,
        },
      ],
    });
  }

  if (createButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: createButtons,
    });
  }

  if (renameButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: renameButtons,
    });
  }

  if (resetButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: resetButtons,
    });
  }

  if (deleteButtons.length > 0) {
    containerComponents.push({
      type: 1,
      components: deleteButtons,
    });
  }

  containerComponents.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 1,
        label: '← Back to Dashboard',
        custom_id: 'nav:dashboard',
      },
    ],
  });

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x3498db,
          components: containerComponents,
        },
      ],
    },
  };
}

export function buildDeleteConfirmResponse(save: SaveSlot) {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe74c3c,
          components: [
            {
              type: 10,
              content:
                `## ⚠️ Confirm Delete Save\n` +
                `Are you sure you want to permanently delete **Slot ${save.slot_number} — ${save.name}**?\n` +
                `This action cannot be undone.`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 4,
                  label: `Yes, Delete "${save.name.slice(0, 20)}"`,
                  custom_id: `save:del_confirm:${save.save_id}`,
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Cancel',
                  custom_id: 'nav:saves',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildResetConfirmResponse(save: SaveSlot) {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe67e22,
          components: [
            {
              type: 10,
              content:
                `## ⚠️ Confirm Reset Save\n` +
                `Are you sure you want to **reset** **Slot ${save.slot_number} — ${save.name}**?\n` +
                `Currencies, streak, difficulty, starter kit, draft roll, and licenses for this slot will be wiped.`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 4,
                  label: `Yes, Reset "${save.name.slice(0, 20)}"`,
                  custom_id: `save:reset_confirm:${save.save_id}`,
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Cancel',
                  custom_id: 'nav:saves',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildSaveNameModal(
  customId: string,
  title: string,
  currentName = ''
) {
  return {
    type: 9, // MODAL
    data: {
      custom_id: customId,
      title,
      components: [
        {
          type: 1,
          components: [
            {
              type: 4, // TextInput
              custom_id: 'save_name',
              label: 'Save Slot Name',
              style: 1, // Short
              min_length: 1,
              max_length: 32,
              required: true,
              value: currentName,
              placeholder: 'e.g. Island Survivor',
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminPlaceholderResponse(
  dailyResetHourUtc = 0,
  dailyResetMinuteUtc = 0,
  note?: string
) {
  const nextResetIso = getNextResetIso(
    new Date(),
    dailyResetHourUtc,
    dailyResetMinuteUtc
  );
  const resetLabel = formatResetTimeLabel(
    dailyResetHourUtc,
    dailyResetMinuteUtc
  );

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe67e22,
          components: [
            {
              type: 10,
              content:
                `## 🛡️ Server Admin Panel\n` +
                `**Daily Reset Time:** ${formatLocalTimestamp(nextResetIso, 't')} daily (${formatLocalTimestamp(nextResetIso, 'R')}) *(stored as ${resetLabel} UTC)*\n` +
                `Applies to all daily resets on this server (Daily Pursuits, Daily Draft Roll, etc.).` +
                (note ? `\n\n${note}` : ''),
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 1,
                  label: 'Set Daily Reset Time',
                  custom_id: 'admin:set_reset_time',
                },
                {
                  type: 2,
                  style: 1,
                  label: 'RP Admin Roles',
                  custom_id: 'admin:roles',
                },
                {
                  type: 2,
                  style: 3,
                  label: '± Coins/Essence',
                  custom_id: 'admin:currency',
                },
                {
                  type: 2,
                  style: 3,
                  label: 'Grant Card',
                  custom_id: 'admin:grant_card',
                },
                {
                  type: 2,
                  style: 4,
                  label: 'Grant ALL Cards',
                  custom_id: 'admin:grant_all_cards',
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

export function buildDailyResetModal(
  currentHourUtc = 0,
  currentMinuteUtc = 0
) {
  return {
    type: 9, // MODAL
    data: {
      custom_id: 'admin:modal_reset_time',
      title: 'Set Server Daily Reset Time',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4, // TextInput
              custom_id: 'reset_time_utc',
              label: 'Reset Time in HH:MM (UTC, 00:00-23:59)',
              style: 1,
              min_length: 4,
              max_length: 5,
              required: true,
              value: formatResetTimeLabel(currentHourUtc, currentMinuteUtc),
              placeholder: '00:00',
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminCurrencyModal() {
  return {
    type: 9,
    data: {
      custom_id: 'admin:modal_currency',
      title: 'Admin: Adjust Coins / Essence',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'target_user_id',
              label: 'Target User ID (blank = yourself)',
              style: 1,
              required: false,
              placeholder: 'Discord user ID or leave blank',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'currency',
              label: 'Currency (evo_coins or primal_essence)',
              style: 1,
              required: true,
              value: 'evo_coins',
              placeholder: 'evo_coins or primal_essence',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'amount',
              label: 'Amount (use - to remove, e.g. 500 or -200)',
              style: 1,
              required: true,
              placeholder: '500',
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminGrantCardModal() {
  return {
    type: 9,
    data: {
      custom_id: 'admin:modal_grant_card',
      title: 'Admin: Grant Card to Inventory',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'target_user_id',
              label: 'Target User ID (blank = yourself)',
              style: 1,
              required: false,
              placeholder: 'Discord user ID or leave blank',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'card_name',
              label: 'Exact Card Name (from cardDB.json)',
              style: 1,
              required: true,
              placeholder: 'e.g. Recolor Card',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'quantity',
              label: 'Quantity',
              style: 1,
              required: true,
              value: '1',
              placeholder: '1',
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminGrantAllCardsModal() {
  return {
    type: 9,
    data: {
      custom_id: 'admin:modal_grant_all_cards',
      title: 'Admin: Grant ALL Cards',
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'target_user_id',
              label: 'Target User ID (blank = yourself)',
              style: 1,
              required: false,
              placeholder: 'Discord user ID or leave blank',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'quantity',
              label: 'Quantity per Card (1-99)',
              style: 1,
              required: true,
              value: '1',
              placeholder: '1',
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminRolesSelectResponse(currentRoleIds: string[]) {
  const currentText =
    currentRoleIds.length > 0
      ? currentRoleIds.map((id) => `<@&${id}>`).join(', ')
      : '*None configured (only Discord Administrators can open Admin Panel).*';

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0xe67e22,
          components: [
            {
              type: 10,
              content:
                `## 🛡️ Custom RP Admin Roles\n` +
                `Current roles: ${currentText}\n\n` +
                `Select one or more roles below to grant access to the Server Admin Panel:`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: [
                {
                  type: 6, // ROLE_SELECT
                  custom_id: 'admin:pick_roles',
                  placeholder: 'Select RP Admin role(s)...',
                  min_values: 0,
                  max_values: 10,
                },
              ],
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Back to Admin Panel',
                  custom_id: 'nav:admin',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
