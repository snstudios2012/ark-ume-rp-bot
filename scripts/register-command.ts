/**
 * Registers Supply Crate V1 slash commands (server-only: contexts=[0], integration_types=[0]).
 *
 * Usage:
 *   DISCORD_APPLICATION_ID=... DISCORD_TOKEN=... npx tsx scripts/register-command.ts
 *   DISCORD_APPLICATION_ID=... DISCORD_TOKEN=... DISCORD_GUILD_ID=... npx tsx scripts/register-command.ts
 *   (or pass --guild <GUILD_ID>)
 */

const CHANNEL_TEXT = 0;
const CHANNEL_CATEGORY = 4;

const OPTION_TYPE = {
  SUB_COMMAND: 1,
  STRING: 3,
  INTEGER: 4,
  CHANNEL: 7,
  MENTIONABLE: 9,
  ATTACHMENT: 11,
} as const;

const ADMIN_DEFAULT_MEMBER_PERMISSIONS = String(1 << 5); // MANAGE_GUILD

const commands = [
  {
    name: 'currency',
    description: 'Add, edit, or delete server currencies for Supply Crate shops.',
    contexts: [0],
    integration_types: [0],
    default_member_permissions: ADMIN_DEFAULT_MEMBER_PERMISSIONS,
  },
  {
    name: 'shop',
    description: 'Create or configure a Supply Crate shop in this server.',
    contexts: [0],
    integration_types: [0],
    default_member_permissions: ADMIN_DEFAULT_MEMBER_PERMISSIONS,
    options: [
      {
        name: 'create',
        description: 'Create a new shop and post its empty #catalog card.',
        type: OPTION_TYPE.SUB_COMMAND,
        options: [
          {
            name: 'name',
            description: 'Optional: leave blank to open the interactive shop setup panel.',
            type: OPTION_TYPE.STRING,
            required: false,
          },
          {
            name: 'prefix',
            description: 'Order ID prefix (unique per server, e.g. SHP).',
            type: OPTION_TYPE.STRING,
            required: false,
          },
          {
            name: 'owner',
            description: 'Shop Owner role or user.',
            type: OPTION_TYPE.MENTIONABLE,
            required: false,
          },
          {
            name: 'catalog_channel',
            description: 'Public #catalog channel (leave empty to auto-create).',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_TEXT],
          },
          {
            name: 'orders_category',
            description: 'Category for ticket channels (leave empty to auto-create).',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_CATEGORY],
          },
          {
            name: 'logs_channel',
            description: 'Private #shop-logs channel (leave empty to auto-create).',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_TEXT],
          },
          {
            name: 'default_stack_mode',
            description: 'Tie-breaker discount stacking mode.',
            type: OPTION_TYPE.STRING,
            required: false,
            choices: [
              { name: 'Highest Only (default)', value: 'highest_only' },
              { name: 'Multiplicative', value: 'multiplicative' },
            ],
          },
          {
            name: 'max_open_tickets',
            description: 'Max open tickets per buyer for this shop (default: 1).',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'max_lines',
            description: 'Max line items per ticket (default: 10).',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'max_qty_per_line',
            description: 'Max quantity per line item (default: 10).',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'override_wait_hours',
            description: 'Hours before Shop Owner 24h override unlocks (default: 24).',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'draft_reminder_hours',
            description: 'Hours before idle draft reminder pings buyer (default: 12).',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'banner_url',
            description: 'Optional shop banner (HTTPS image URL or #bot-assets message link).',
            type: OPTION_TYPE.STRING,
            required: false,
          },
        ],
      },
      {
        name: 'config',
        description: 'Update settings for an existing shop.',
        type: OPTION_TYPE.SUB_COMMAND,
        options: [
          {
            name: 'prefix',
            description: 'Order prefix of the shop to configure.',
            type: OPTION_TYPE.STRING,
            required: false,
          },
          {
            name: 'owner',
            description: 'New Shop Owner role or user.',
            type: OPTION_TYPE.MENTIONABLE,
            required: false,
          },
          {
            name: 'catalog_channel',
            description: 'New #catalog channel.',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_TEXT],
          },
          {
            name: 'orders_category',
            description: 'New Orders category.',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_CATEGORY],
          },
          {
            name: 'logs_channel',
            description: 'New #shop-logs channel.',
            type: OPTION_TYPE.CHANNEL,
            required: false,
            channel_types: [CHANNEL_TEXT],
          },
          {
            name: 'default_stack_mode',
            description: 'Tie-breaker discount stacking mode.',
            type: OPTION_TYPE.STRING,
            required: false,
            choices: [
              { name: 'Highest Only', value: 'highest_only' },
              { name: 'Multiplicative', value: 'multiplicative' },
            ],
          },
          {
            name: 'max_open_tickets',
            description: 'Max open tickets per buyer.',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'max_lines',
            description: 'Max line items per ticket.',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'max_qty_per_line',
            description: 'Max quantity per line item.',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'override_wait_hours',
            description: 'Hours before Shop Owner override unlocks.',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'draft_reminder_hours',
            description: 'Hours before idle draft reminder pings buyer.',
            type: OPTION_TYPE.INTEGER,
            required: false,
            min_value: 1,
          },
          {
            name: 'banner_url',
            description: 'Optional shop banner (HTTPS URL, #bot-assets link, or "none" to clear).',
            type: OPTION_TYPE.STRING,
            required: false,
          },
        ],
      },
      {
        name: 'import',
        description: 'Bulk import catalog items from a .csv file (or omit file for template).',
        type: OPTION_TYPE.SUB_COMMAND,
        options: [
          {
            name: 'file',
            description: 'CSV: category,name,quality,notes,status,materials,fees (quality/notes optional)',
            type: OPTION_TYPE.ATTACHMENT,
            required: false,
          },
          {
            name: 'prefix',
            description: 'Shop prefix (required if this server has multiple shops).',
            type: OPTION_TYPE.STRING,
            required: false,
          },
        ],
      },
    ],
  },
];

async function main() {
  const appId = process.env.DISCORD_APPLICATION_ID;
  const token = process.env.DISCORD_TOKEN ?? process.env.DISCORD_BOT_TOKEN;
  if (!appId || !token) {
    console.error('Missing DISCORD_APPLICATION_ID or DISCORD_TOKEN / DISCORD_BOT_TOKEN environment variables.');
    process.exit(1);
  }

  const guildFlagIdx = process.argv.indexOf('--guild');
  const guildId =
    (guildFlagIdx !== -1 ? process.argv[guildFlagIdx + 1] : undefined) ||
    process.env.DISCORD_GUILD_ID;

  const endpoint = guildId
    ? `https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`
    : `https://discord.com/api/v10/applications/${appId}/commands`;

  console.log(
    `Registering ${commands.length} command(s) ${guildId ? `to guild ${guildId}` : 'globally'}...`,
  );

  const res = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  if (!res.ok) {
    console.error(`Failed (${res.status}): ${await res.text()}`);
    process.exit(1);
  }

  console.log('Successfully registered Supply Crate V1 commands.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
