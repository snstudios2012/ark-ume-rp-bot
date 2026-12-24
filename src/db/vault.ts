export interface CodeVaultEntry {
  vault_id: string;
  save_id: string;
  label: string;
  code: string;
  created_at: string;
  expires_at: string;
}

const VAULT_TTL_HOURS = 24;

export async function addCodeVaultEntry(
  db: D1Database,
  saveId: string,
  label: string,
  code: string
): Promise<CodeVaultEntry> {
  const vaultId = crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + VAULT_TTL_HOURS * 60 * 60 * 1000);

  const createdAt = now.toISOString();
  const expiresAt = expires.toISOString();

  await db
    .prepare(
      `INSERT INTO code_vault (vault_id, save_id, label, code, created_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(vaultId, saveId, label, code, createdAt, expiresAt)
    .run();

  return {
    vault_id: vaultId,
    save_id: saveId,
    label,
    code,
    created_at: createdAt,
    expires_at: expiresAt,
  };
}

export async function getActiveCodeVaultEntries(
  db: D1Database,
  saveId: string,
  nowIso: string = new Date().toISOString()
): Promise<CodeVaultEntry[]> {
  const result = await db
    .prepare(
      `SELECT vault_id, save_id, label, code, created_at, expires_at
       FROM code_vault
       WHERE save_id = ?1 AND expires_at > ?2
       ORDER BY created_at DESC`
    )
    .bind(saveId, nowIso)
    .all<CodeVaultEntry>();

  return result.results ?? [];
}
