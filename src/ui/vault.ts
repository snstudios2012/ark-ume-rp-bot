import type { CodeVaultEntry } from '../db/vault';
import { EPHEMERAL_COMPONENTS_V2, EPHEMERAL_FLAG } from './flags';

function toUnix(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

export function buildRawCodeCopyResponse(code: string) {
  return {
    type: 4,
    data: {
      flags: EPHEMERAL_FLAG,
      content: code,
    },
  };
}

export function buildCodeVaultResponse(
  entries: CodeVaultEntry[],
  responseType: 4 | 7 = 7
) {
  const visible = entries.slice(0, 5);
  const bodyContent =
    visible.length === 0
      ? '*Your Code Vault is empty. Redeemed spawn codes are stored here for 24 hours.*'
      : visible
          .map((e, i) => {
            const acquired = toUnix(e.created_at);
            const expires = toUnix(e.expires_at);
            return (
              `**${i + 1}. ${e.label}**\n` +
              `Acquired: <t:${acquired}:f> | Expires: <t:${expires}:f> (<t:${expires}:R>)\n` +
              `${e.code}`
            );
          })
          .join('\n\n');

  const containerComponents: Array<Record<string, unknown>> = [
    {
      type: 10,
      content:
        `## 🔐 Code Vault (24h Backup)\n` +
        `Spawn codes expire 24 hours after redemption. Times are shown in your local timezone.\n` +
        `*(Discord cannot auto-copy to your clipboard — tap **Copy #** for the plain code and copy it manually.)*`,
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
    {
      type: 10,
      content: bodyContent,
    },
    {
      type: 14,
      divider: true,
      spacing: 1,
    },
  ];

  if (visible.length > 0) {
    containerComponents.push({
      type: 1,
      components: visible.map((e, i) => ({
        type: 2,
        style: 3,
        label: `Copy #${i + 1}`,
        custom_id: `vault:copy:${e.vault_id}`,
      })),
    });
  }

  containerComponents.push({
    type: 1,
    components: [
      {
        type: 2,
        style: 1,
        label: '← Back to Dashboard',
        custom_id: 'nav:dashboard',
      },
    ],
  });

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x9b59b6,
          components: containerComponents,
        },
      ],
    },
  };
}
