import { EPHEMERAL_COMPONENTS_V2 } from './flags';

export function buildZoologistResponse(params: {
  creatures: string[];
  tamedSet: Set<string>;
  page: number;
  note?: string;
}) {
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(params.creatures.length / pageSize));
  const safePage = Math.max(0, Math.min(params.page, totalPages - 1));
  const slice = params.creatures.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const lines = slice.map((name) => {
    const done = params.tamedSet.has(name);
    return `${done ? '✅' : '⬜'} ${name}`;
  });

  const navButtons: Array<Record<string, unknown>> = [];
  if (safePage > 0) {
    navButtons.push({
      type: 2,
      style: 2,
      label: '← Prev',
      custom_id: `zoo:page:${safePage - 1}`,
    });
  }
  if (safePage < totalPages - 1) {
    navButtons.push({
      type: 2,
      style: 2,
      label: 'Next →',
      custom_id: `zoo:page:${safePage + 1}`,
    });
  }
  navButtons.push({
    type: 2,
    style: 1,
    label: '← Back to Dashboard',
    custom_id: 'nav:dashboard',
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
                `## 🐾 Master Zoologist Tracker (${params.tamedSet.size}/${params.creatures.length} Tamed)\n` +
                `Page ${safePage + 1}/${totalPages}` +
                (params.note ? `\n\n${params.note}` : '') +
                `\n\n` +
                lines.join('\n'),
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
                  custom_id: `zoo:toggle:${safePage}`,
                  placeholder: 'Toggle tamed status...',
                  options: slice.map((name) => ({
                    label: name.slice(0, 100),
                    value: name,
                    description: params.tamedSet.has(name)
                      ? 'Currently Tamed (click to untick)'
                      : 'Not Tamed (click to tick)',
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
