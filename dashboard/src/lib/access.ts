import { notFound, redirect } from 'next/navigation';
import { prisma } from './db';
import { getGuild, getMember, getRoles, memo } from './discord';
import { getSession, type Session } from './session';

export type Level = 'none' | 'staff' | 'admin';
const ZERO = BigInt(0);
const ADMINISTRATOR = BigInt(0x8);
const MANAGE_GUILD = BigInt(0x20);

/**
 * Authoritative server-side permission check. Mirrors the bot's rules:
 * admin = owner, Administrator, Manage Server, or an admin role; staff = a staff role.
 */
export async function computeLevel(guildId: string, userId: string): Promise<Level> {
  return memo(`level:${guildId}:${userId}`, 30_000, async () => {
    try {
      const [guild, roles, member, settings] = await Promise.all([
        getGuild(guildId),
        getRoles(guildId),
        getMember(guildId, userId),
        prisma.guildSettings.findUnique({ where: { guildId } }),
      ]);
      if (!member) return 'none' as Level;
      if (guild.owner_id === userId) return 'admin' as Level;
      let perms = BigInt(roles.find((r) => r.id === guildId)?.permissions ?? '0');
      for (const r of roles) if (member.roles.includes(r.id)) perms |= BigInt(r.permissions);
      if ((perms & ADMINISTRATOR) !== ZERO || (perms & MANAGE_GUILD) !== ZERO) return 'admin' as Level;
      if (settings?.adminRoleIds.some((id) => member.roles.includes(id))) return 'admin' as Level;
      if (settings?.staffRoleIds.some((id) => member.roles.includes(id))) return 'staff' as Level;
      return 'none' as Level;
    } catch {
      return 'none' as Level;
    }
  });
}

/** For server components/layouts: redirects when not signed in or not permitted. */
export async function pageAccess(guildId: string, min: 'staff' | 'admin'): Promise<{ session: Session; level: 'staff' | 'admin'; guildName: string }> {
  const session = await getSession();
  if (!session) redirect('/');
  const guild = await prisma.guild.findUnique({ where: { id: guildId } });
  if (!guild) notFound();
  const level = await computeLevel(guildId, session.userId);
  if (level === 'none' || (min === 'admin' && level !== 'admin')) redirect('/dashboard?denied=1');
  return { session, level: level as 'staff' | 'admin', guildName: guild.name };
}
