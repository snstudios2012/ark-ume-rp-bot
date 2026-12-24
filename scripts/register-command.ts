const applicationId = process.env.DISCORD_APPLICATION_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;

if (!applicationId || !botToken) {
  console.error(
    'Missing required environment variables: DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN'
  );
  process.exit(1);
}

const url = guildId
  ? `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`
  : `https://discord.com/api/v10/applications/${applicationId}/commands`;

const commands = [
  {
    name: 'ark',
    description: 'Open your ARK: UME RP Survivor Dashboard',
    type: 1,
  },
];

async function registerCommands(): Promise<void> {
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${botToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(
      `Failed to register commands (${response.status}): ${errorText}`
    );
    process.exit(1);
  }

  const data = await response.json();
  console.log(
    `Successfully registered /ark command (${guildId ? `guild ${guildId}` : 'global'}):`,
    JSON.stringify(data, null, 2)
  );
}

registerCommands();
