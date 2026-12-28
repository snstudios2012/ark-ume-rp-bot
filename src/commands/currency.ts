import { DISCORD_PERMISSIONS, type Env } from '../config';
import {
  addGuildCurrency,
  listGuildCurrencies,
  removeGuildCurrency,
  renameGuildCurrency,
} from '../db/currencies';
import {
  type DiscordInteraction,
  ephemeralReply,
  hasAnyPermission,
  InteractionResponseType,
  jsonResponse,
} from '../discord/types';
import { ButtonStyle, ComponentType } from '../ui/catalog';

function isCurrencyAdmin(interaction: DiscordInteraction): boolean {
  return hasAnyPermission(
    interaction.member?.permissions,
    DISCORD_PERMISSIONS.ADMINISTRATOR,
    DISCORD_PERMISSIONS.MANAGE_GUILD,
  );
}

function getModalValue(interaction: DiscordInteraction, customId: string): string {
  for (const row of interaction.data?.components ?? []) {
    if (row.component?.custom_id === customId) return row.component.value ?? '';
    for (const c of row.components ?? []) {
      if (c.custom_id === customId) return c.value ?? '';
    }
  }
  return '';
}

async function buildCurrencyPanelData(db: D1Database, guildId: string, includeFlags: boolean) {
  const currencies = await listGuildCurrencies(db, guildId);
  const currencyLine =
    currencies.length === 0
      ? '_None added yet._'
      : currencies.map((c) => `• ${c}`).join('\n');

  const components: Array<{ type: number; components: unknown[] }> = [
    {
      type: ComponentType.ACTION_ROW,
      components: [
        {
          type: ComponentType.BUTTON,
          style: ButtonStyle.PRIMARY,
          label: 'Add Currency',
          custom_id: 'sc:cur:add',
        },
      ],
    },
  ];

  if (currencies.length > 0) {
    components.push(
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3, // STRING_SELECT
            custom_id: 'sc:cur:edit',
            placeholder: 'Edit currency...',
            options: currencies.slice(0, 25).map((c) => ({
              label: c.slice(0, 100),
              value: c.slice(0, 100),
            })),
          },
        ],
      },
      {
        type: ComponentType.ACTION_ROW,
        components: [
          {
            type: 3, // STRING_SELECT
            custom_id: 'sc:cur:delete',
            placeholder: 'Delete currency...',
            options: currencies.slice(0, 25).map((c) => ({
              label: c.slice(0, 100),
              value: c.slice(0, 100),
            })),
          },
        ],
      },
    );
  }

  return {
    embeds: [
      {
        title: 'Supply Crate — Server Currencies',
        description:
          'Manage the approved currencies that Shop Owners can select when setting fees.',
        fields: [
          { name: 'Currencies', value: currencyLine.slice(0, 1024), inline: false },
        ],
      },
    ],
    ...(includeFlags ? { flags: 1 << 6 } : {}),
    components,
  };
}

export async function handleCurrencyCommand(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('This command can only be used inside a server.');
  if (!isCurrencyAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  return jsonResponse({
    type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: await buildCurrencyPanelData(env.DB, guildId, true),
  });
}

export async function handleCurrencyComponent(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isCurrencyAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const customId = interaction.data?.custom_id ?? '';
  if (customId === 'sc:cur:add') {
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: 'sc:cur_modal:add',
        title: 'Add Currency',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'currency_name',
                label: 'Currency Name',
                style: 1,
                required: true,
                max_length: 40,
                placeholder: 'Enter currency name',
              },
            ],
          },
        ],
      },
    });
  }

  if (customId === 'sc:cur:edit') {
    const oldName = interaction.data?.values?.[0];
    if (!oldName) return ephemeralReply('No currency selected.');
    return jsonResponse({
      type: InteractionResponseType.MODAL,
      data: {
        custom_id: `sc:cur_modal:edit:${oldName}`.slice(0, 100),
        title: 'Edit Currency',
        components: [
          {
            type: ComponentType.ACTION_ROW,
            components: [
              {
                type: ComponentType.TEXT_INPUT,
                custom_id: 'currency_name',
                label: 'Currency Name',
                style: 1,
                required: true,
                value: oldName,
                max_length: 40,
              },
            ],
          },
        ],
      },
    });
  }

  if (customId === 'sc:cur:delete') {
    const name = interaction.data?.values?.[0];
    if (!name) return ephemeralReply('No currency selected.');
    await removeGuildCurrency(env.DB, guildId, name);
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: await buildCurrencyPanelData(env.DB, guildId, false),
    });
  }

  return ephemeralReply('Unknown currency action.');
}

export async function handleCurrencyModal(
  interaction: DiscordInteraction,
  env: Env,
): Promise<Response> {
  const guildId = interaction.guild_id;
  if (!guildId) return ephemeralReply('Server only.');
  if (!isCurrencyAdmin(interaction)) return ephemeralReply('Admins or Server Managers only.');

  const customId = interaction.data?.custom_id ?? '';
  const name = getModalValue(interaction, 'currency_name').trim();
  if (!name) return ephemeralReply('Currency name cannot be empty.');

  if (customId === 'sc:cur_modal:add') {
    await addGuildCurrency(env.DB, guildId, name);
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: await buildCurrencyPanelData(env.DB, guildId, false),
    });
  }

  if (customId.startsWith('sc:cur_modal:edit:')) {
    const oldName = customId.slice('sc:cur_modal:edit:'.length);
    await renameGuildCurrency(env.DB, guildId, oldName, name);
    return jsonResponse({
      type: InteractionResponseType.UPDATE_MESSAGE,
      data: await buildCurrencyPanelData(env.DB, guildId, false),
    });
  }

  return ephemeralReply('Unknown currency modal.');
}
