export type SpecialCardKind = 'crate' | 'level_up' | 'level_up_aoe' | 'time' | 'horde';

export function detectSpecialCardKind(rewardCategory: string, cardName: string): SpecialCardKind | null {
  const cat = rewardCategory.trim().toLowerCase();
  const name = cardName.trim().toLowerCase();

  if (cat === 'crate' || name.includes('space crate')) return 'crate';
  if (cat === 'level up aoe' || name.includes('level aoe')) return 'level_up_aoe';
  if (cat === 'level up' || name.includes('insta level')) return 'level_up';
  if (cat === 'time' || name.includes('time selector')) return 'time';
  if (cat === 'horde' || name.includes('osd-element') || name.includes('horde')) return 'horde';
  return null;
}

export function buildSpecialCardModal(kind: SpecialCardKind, cardIndex: number, cardName: string) {
  const customId = `modal:special:${kind}:${cardIndex}`;

  if (kind === 'crate') {
    return {
      type: 9,
      data: {
        custom_id: customId,
        title: cardName.slice(0, 45),
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'skybox_id',
                label: 'Skybox ID (0–7)',
                style: 1,
                required: true,
                placeholder: '0',
              },
            ],
          },
        ],
      },
    };
  }

  if (kind === 'level_up') {
    return {
      type: 9,
      data: {
        custom_id: customId,
        title: cardName.slice(0, 45),
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'stat',
                label: 'Stat (health, stamina, melee, weight, etc.)',
                style: 1,
                required: true,
                value: 'health',
              },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'levels',
                label: 'Number of Levels',
                style: 1,
                required: true,
                value: '10',
              },
            ],
          },
        ],
      },
    };
  }

  if (kind === 'level_up_aoe') {
    return {
      type: 9,
      data: {
        custom_id: customId,
        title: cardName.slice(0, 45),
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'stat',
                label: 'Stat (health, stamina, melee, weight, etc.)',
                style: 1,
                required: true,
                value: 'health',
              },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'range',
                label: 'Range (500–5000, step 500)',
                style: 1,
                required: true,
                value: '1000',
              },
            ],
          },
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'levels',
                label: 'Number of Levels',
                style: 1,
                required: true,
                value: '10',
              },
            ],
          },
        ],
      },
    };
  }

  if (kind === 'time') {
    return {
      type: 9,
      data: {
        custom_id: customId,
        title: cardName.slice(0, 45),
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'time_str',
                label: 'Time (HH:MM:SS, e.g. 12:00:00)',
                style: 1,
                required: true,
                value: '12:00:00',
              },
            ],
          },
        ],
      },
    };
  }

  // horde
  return {
    type: 9,
    data: {
      custom_id: customId,
      title: cardName.slice(0, 45),
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'mode',
              label: 'Mode (CRATE or ELEMENT)',
              style: 1,
              required: true,
              value: 'CRATE',
            },
          ],
        },
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: 'difficulty',
              label: 'Difficulty (1–4)',
              style: 1,
              required: true,
              value: '1',
            },
          ],
        },
      ],
    },
  };
}
