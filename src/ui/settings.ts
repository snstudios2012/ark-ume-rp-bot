import type { SaveSlot } from '../db/saves';
import { calculateMaxWildLevel, calculateQuality } from '../game/quality';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildSettingsResponse(save: SaveSlot, isAdmin: boolean) {
  const diffLine =
    save.difficulty_value !== null
      ? `**Difficulty:** ${save.difficulty_value} (Max Wild: ${calculateMaxWildLevel(save.difficulty_value)} | Quality: ${calculateQuality(save.difficulty_value)})`
      : `**Difficulty:** *Not set yet*`;

  const row1: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: 1,
      label: 'Saves',
      custom_id: 'nav:saves',
    },
    {
      type: 2,
      style: 2,
      label: save.difficulty_value === null ? 'Set Difficulty' : 'Change Difficulty',
      custom_id: 'onboard:difficulty',
    },
    {
      type: 2,
      style: 4,
      label: 'Death +1',
      custom_id: 'dash:death_plus',
    },
  ];

  if (isAdmin) {
    row1.push({
      type: 2,
      style: 4,
      label: 'Admin',
      custom_id: 'nav:admin',
    });
  }

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x95a5a6,
          components: [
            {
              type: 10,
              content:
                `## ⚙️ Settings — Slot ${save.slot_number} (*${save.name}*)\n` +
                `${diffLine}\n` +
                `**Deaths:** ${save.death_count} 💀`,
            },
            {
              type: 14,
              divider: true,
              spacing: 1,
            },
            {
              type: 1,
              components: row1,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 2,
                  label: '← Back to Dashboard',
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
