import { getOrCreateDefaultSave } from '../db/saves';
import { getActiveCodeVaultEntries } from '../db/vault';
import { buildCodeVaultResponse, buildRawCodeCopyResponse } from '../ui/vault';
import { ephemeralMessage, jsonResponse, type RouteContext } from './context';

export async function handleVaultComponent(
  ctx: RouteContext
): Promise<Response | null> {
  const { env, guildId, user, customId } = ctx;

  if (customId === 'nav:vault') {
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const entries = await getActiveCodeVaultEntries(env.DB, save.save_id);
    return jsonResponse(buildCodeVaultResponse(entries, 7));
  }

  if (customId.startsWith('vault:copy:')) {
    const vaultId = customId.split(':')[2] ?? '';
    const save = await getOrCreateDefaultSave(env.DB, guildId, user.id);
    const entries = await getActiveCodeVaultEntries(env.DB, save.save_id);
    const entry = entries.find((e) => e.vault_id === vaultId);
    if (!entry) {
      return ephemeralMessage('Code Vault entry not found or expired.');
    }
    return jsonResponse(buildRawCodeCopyResponse(entry.code));
  }

  return null;
}
