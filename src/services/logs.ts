import { AttachmentBuilder, EmbedBuilder, Guild } from 'discord.js';
import type { GuildSettings } from '@prisma/client';
import { logger } from '../lib/logger';

async function sendTo(guild: Guild, channelId: string | null | undefined, payload: { embeds?: EmbedBuilder[]; files?: AttachmentBuilder[] }) {
  if (!channelId) return;
  try {
    const ch = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId));
    if (ch && ch.isTextBased()) await ch.send(payload);
  } catch (err) {
    logger.warn({ err, channelId }, 'Failed to send to log channel');
  }
}

export const sendLog = (guild: Guild, s: GuildSettings, embed: EmbedBuilder) =>
  sendTo(guild, s.logChannelId, { embeds: [embed] });

export const sendTranscriptLog = (guild: Guild, s: GuildSettings, embed: EmbedBuilder, file: AttachmentBuilder) =>
  sendTo(guild, s.transcriptChannelId ?? s.logChannelId, { embeds: [embed], files: [file] });
