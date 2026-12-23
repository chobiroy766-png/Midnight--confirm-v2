import { EmbedBuilder, InteractionReplyOptions, MessageFlags } from 'discord.js';
import { BRAND } from './config';

export function parseColor(hex?: string | null): number {
  if (!hex) return BRAND.color;
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  return m ? parseInt(m[1], 16) : BRAND.color;
}

export function brandEmbed(color?: string | null): EmbedBuilder {
  return new EmbedBuilder().setColor(parseColor(color)).setFooter({ text: BRAND.footer }).setTimestamp();
}

export const okReply = (text: string): InteractionReplyOptions => ({
  embeds: [new EmbedBuilder().setColor(BRAND.color).setDescription(`✅ ${text}`)],
  flags: MessageFlags.Ephemeral,
});

export const errReply = (text: string): InteractionReplyOptions => ({
  embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(`❌ ${text}`)],
  flags: MessageFlags.Ephemeral,
});

export const stars = (n: number) => '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
