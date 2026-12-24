import type { PlayerSave } from '../db/queries';

const IS_COMPONENTS_V2 = 1 << 15; // 32768

export function buildDashboardResponse(save: PlayerSave, username: string) {
  return {
    type: 4, // CHANNEL_MESSAGE_WITH_SOURCE
    data: {
      flags: IS_COMPONENTS_V2,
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
                `**Active Save:** Slot ${save.slot_number} — *${save.slot_name}*`,
                `**Evo Coins:** ${save.evo_coins.toLocaleString()}`,
                `**Primal Essence:** ${save.primal_essence.toLocaleString()}`,
                `**Day Streak:** ${save.day_streak} 🔥`,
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
                  type: 2, // Button
                  style: 1, // Primary
                  label: 'Daily Roll',
                  custom_id: 'nav:daily_roll',
                },
                {
                  type: 2,
                  style: 2, // Secondary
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
              components: [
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
              ],
            },
          ],
        },
      ],
    },
  };
}
