import { getAllCards } from '../game/cards';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildAdminUserSelectResponse(
  action: 'currency' | 'card' | 'all_cards',
  title: string,
  description: string
) {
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
              content: `## 🛡️ ${title}\n${description}`,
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
                  type: 5, // USER_SELECT (native Discord member dropdown)
                  custom_id: `admin:pick_user:${action}`,
                  placeholder: 'Select a server member...',
                  min_values: 1,
                  max_values: 1,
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

export function buildAdminCardSelectResponse(
  targetUserId: string,
  page: number
) {
  const allCards = getAllCards();
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(allCards.length / pageSize));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = allCards.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const navButtons: Array<Record<string, unknown>> = [];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `admin:card_page:${targetUserId}:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `admin:card_page:${targetUserId}:${safePage + 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 2,
    label: '← Admin Panel',
    custom_id: 'nav:admin',
  });

  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x2ecc71,
          components: [
            {
              type: 10,
              content:
                `## 🛡️ Grant Card to <@${targetUserId}>\n` +
                `Select a card from \`cardDB.json\` (Page ${safePage + 1}/${totalPages}):`,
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
                  type: 3, // StringSelect
                  custom_id: `admin:pick_card:${targetUserId}:${safePage}`,
                  placeholder: 'Choose a card to grant (×1)...',
                  options: slice.map((c, idx) => ({
                    label: c.card_name.slice(0, 100),
                    value: String(safePage * pageSize + idx),
                    description: `${c.card_type} • ${c.reward_category}`.slice(0, 100),
                  })),
                },
              ],
            },
            {
              type: 1,
              components: navButtons,
            },
          ],
        },
      ],
    },
  };
}

export function buildAdminCurrencyForUserModal(targetUserId: string) {
  return {
    type: 9,
    data: {
      custom_id: `admin:modal_cur:${targetUserId}`,
      title: 'Adjust Coins / Essence',
      components: [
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
