import { GuildMember, PermissionFlagsBits } from 'discord.js';
import type { GuildSettings } from '@prisma/client';

export function isAdmin(member: GuildMember, settings: GuildSettings): boolean {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  return settings.adminRoleIds.some((id) => member.roles.cache.has(id));
}

export function isStaff(member: GuildMember, settings: GuildSettings, extraRoleIds: string[] = []): boolean {
  if (isAdmin(member, settings)) return true;
  const roles = [...settings.staffRoleIds, ...extraRoleIds];
  return roles.some((id) => member.roles.cache.has(id));
}
