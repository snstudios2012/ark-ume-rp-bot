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

  try {
    const row = await db
      .prepare('SELECT rp_admin_role_id FROM guild_settings WHERE guild_id = ?1')
      .bind(interaction.guild_id)
      .first<{ rp_admin_role_id: string | null }>();

    if (row?.rp_admin_role_id && member.roles.includes(row.rp_admin_role_id)) {
      return true;
    }
  } catch (err) {
    console.error('Failed to query guild_settings:', err);
  }

  try {
    const rolesRes = await db
      .prepare('SELECT role_id FROM guild_admin_roles WHERE guild_id = ?1')
      .bind(interaction.guild_id)
      .all<{ role_id: string }>();

    const allowed = new Set((rolesRes.results ?? []).map((r) => r.role_id));
    if (member.roles.some((r) => allowed.has(r))) {
      return true;
    }
  } catch (err) {
    console.error('Failed to query guild_admin_roles:', err);
  }

  return false;
}

export interface PanelOwnershipInteraction {
  message?: {
    interaction_metadata?: {
      user?: {
        id: string;
      };
    };
    interaction?: {
      user?: {
        id: string;
      };
    };
  };
}

export function isAdminCustomId(customId: string): boolean {
  return customId === 'nav:admin' || customId.startsWith('admin:');
}

export function isPanelOwner(
  interaction: PanelOwnershipInteraction,
  clickingUserId: string
): boolean {
  const ownerId =
    interaction.message?.interaction_metadata?.user?.id ??
    interaction.message?.interaction?.user?.id;
  if (!ownerId) {
    return true;
  }
  return ownerId === clickingUserId;
}
