import type { SaveSlot } from '../db/saves';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildDashboardResponse(
  save: SaveSlot,
  username: string,
  isAdmin: boolean,
  responseType: 4 | 7 = 4
) {
  const row2Components: Array<Record<string, unknown>> = [
    {
      type: 2,
      style: 2,
      label: 'Shop',
      custom_id: 'nav:shop',
    },
    {
      type: 2,
      style: 2,
      label: 'Inventory',
      custom_id: 'nav:inventory',
    },
    {
      type: 2,
      style: 2,
      label: 'Saves',
      custom_id: 'nav:saves',
    },
  ];

  if (isAdmin) {
    row2Components.push({
      type: 2,
      style: 4, // Danger/Admin accent
      label: 'Admin',
      custom_id: 'nav:admin',
    });
  }

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17, // Container
          accent_color: 0x2ecc71,
          components: [
            {
              type: 10, // TextDisplay
              content: `## 🦖 ARK: UME RP — Survivor Dashboard\nWelcome back, **${username}**!`,
            },
            {
              type: 14, // Separator
              divider: true,
              spacing: 1,
            },
            {
              type: 10, // TextDisplay
              content: [
                `**Active Save:** Slot ${save.slot_number} — *${save.name}*`,
                `**Evo Coins:** ${save.evo_coins.toLocaleString()}`,
                `**Primal Essence:** ${save.primal_essence.toLocaleString()}`,
                `**Day Streak:** ${save.streak} 🔥`,
              ].join('\n'),
            },
            {
              type: 14, // Separator
              divider: true,
              spacing: 1,
            },
            {
              type: 1, // ActionRow 1
              components: [
                {
                  type: 2,
                  style: 1,
                  label: 'Daily Roll',
                  custom_id: 'nav:daily_roll',
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Pursuits',
                  custom_id: 'nav:pursuits',
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Supply Crate',
                  custom_id: 'nav:supply_crate',
                },
              ],
            },
            {
              type: 1, // ActionRow 2
              components: row2Components,
            },
          ],
        },
      ],
    },
  };
}
