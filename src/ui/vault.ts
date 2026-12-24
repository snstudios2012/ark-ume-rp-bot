import type { CodeVaultEntry } from '../db/vault';
import { EPHEMERAL_COMPONENTS_V2 } from './flags';

function toUnix(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

export function buildCodeVaultResponse(
  entries: CodeVaultEntry[],
  responseType: 4 | 7 = 7
) {
  const bodyContent =
    entries.length === 0
      ? '*Your Code Vault is empty. Redeemed spawn codes are stored here for 24 hours.*'
      : entries
          .slice(0, 10)
          .map((e) => {
            const acquired = toUnix(e.created_at);
            const expires = toUnix(e.expires_at);
            return (
              `**${e.label}**\n` +
              `Acquired: <t:${acquired}:f> | Expires: <t:${expires}:f> (<t:${expires}:R>)\n` +
              `\`\`\`\n${e.code}\n\`\`\``
            );
          })
          .join('\n\n');

  return {
    type: responseType,
    data: {
      flags: EPHEMERAL_COMPONENTS_V2,
      components: [
        {
          type: 17,
          accent_color: 0x9b59b6,
          components: [
            {
              type: 10,
              content:
                `## 🔐 Code Vault (24h Backup)\n` +
                `Spawn codes expire 24 hours after redemption. Times are shown in your local timezone.`,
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
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 1,
                  label: '← Back to Dashboard',
                  custom_id: 'nav:dashboard',
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
