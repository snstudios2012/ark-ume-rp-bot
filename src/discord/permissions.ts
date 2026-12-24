export interface PermissionInteraction {
  guild_id?: string;
  member?: {
    permissions?: string;
    roles?: string[];
  };
}

const ADMINISTRATOR_BIT = 0x8n;

export async function isServerAdmin(
  interaction: PermissionInteraction,
  db: D1Database
): Promise<boolean> {
  const member = interaction.member;
  if (!member) {
    return false;
  }

  if (member.permissions) {
    try {
      const perms = BigInt(member.permissions);
      if ((perms & ADMINISTRATOR_BIT) !== 0n) {
        return true;
      }
    } catch {
      // Ignore malformed permission bitfield
    }
  }

  if (!interaction.guild_id || !member.roles || member.roles.length === 0) {
    return false;
  }

  const row = await db
    .prepare('SELECT rp_admin_role_id FROM guild_settings WHERE guild_id = ?1')
    .bind(interaction.guild_id)
    .first<{ rp_admin_role_id: string | null }>();

  if (row?.rp_admin_role_id && member.roles.includes(row.rp_admin_role_id)) {
    return true;
  }

  return false;
}
