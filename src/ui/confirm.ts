import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildConfirmResponse(params: {
  title: string;
  description: string;
  confirmLabel: string;
  confirmCustomId: string;
  cancelLabel?: string;
  cancelCustomId: string;
  danger?: boolean;
}) {
  return {
    type: 7,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: params.danger ? 0xe74c3c : 0xf1c40f,
          components: [
            {
              type: 10,
              content: `## ${params.title}\n${params.description}`,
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
                  style: params.danger ? 4 : 3,
                  label: params.confirmLabel,
                  custom_id: params.confirmCustomId,
                },
                {
                  type: 2,
                  style: 2,
                  label: params.cancelLabel ?? 'Cancel',
                  custom_id: params.cancelCustomId,
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
