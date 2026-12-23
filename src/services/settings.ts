import type { Guild } from 'discord.js';
import { prisma } from '../lib/db';

/**
 * Returns the guild's settings, creating the guild + settings rows the first time.
 * Read on every use so dashboard edits apply instantly. The common case is a single fast read;
 * the upserts only run when the rows do not exist yet.
 */
export async function getSettings(guild: Guild) {
  const existing = await prisma.guildSettings.findUnique({ where: { guildId: guild.id } });
  if (existing) return existing;
  await prisma.guild.upsert({
    where: { id: guild.id },
    update: { name: guild.name },
    create: { id: guild.id, name: guild.name },
  });
  return prisma.guildSettings.upsert({
    where: { guildId: guild.id },
    update: {},
    create: { guildId: guild.id },
  });
}
