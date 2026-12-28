import { DISCORD_PERMISSIONS } from '../config';
import type { ShopRow } from '../db/shops';
import { type DiscordInteraction, hasAnyPermission } from './types';

export function getActorId(interaction: DiscordInteraction): string | null {
  return interaction.member?.user?.id ?? interaction.user?.id ?? null;
}

export function isServerAdmin(interaction: DiscordInteraction): boolean {
  return hasAnyPermission(
    interaction.member?.permissions,
    DISCORD_PERMISSIONS.ADMINISTRATOR,
    DISCORD_PERMISSIONS.MANAGE_GUILD,
  );
}

export function isShopOwner(interaction: DiscordInteraction, shop: ShopRow): boolean {
  const actorId = getActorId(interaction);
  if (!actorId) return false;
  if (shop.owner_type === 'player') {
    return actorId === shop.owner_id;
  }
  const roles = interaction.member?.roles ?? [];
  return roles.includes(shop.owner_id);
}

export function canManageShop(interaction: DiscordInteraction, shop: ShopRow): boolean {
  return isServerAdmin(interaction) || isShopOwner(interaction, shop);
}
