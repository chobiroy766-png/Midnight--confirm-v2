import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Guild, TextBasedChannel } from 'discord.js';
import type { Panel, PanelCategory } from '@prisma/client';
import { prisma } from '../lib/db';
import { brandEmbed } from '../lib/embeds';
import { getSettings } from './settings';

const STYLES: Record<string, ButtonStyle> = {
  PRIMARY: ButtonStyle.Primary,
  SECONDARY: ButtonStyle.Secondary,
  SUCCESS: ButtonStyle.Success,
  DANGER: ButtonStyle.Danger,
};

function buildRows(categories: PanelCategory[]) {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  const sorted = [...categories].sort((a, b) => a.position - b.position);
  for (let i = 0; i < sorted.length && i < 25; i += 5) {
    const row = new ActionRowBuilder<ButtonBuilder>();
    for (const c of sorted.slice(i, i + 5)) {
      const b = new ButtonBuilder().setCustomId(`p:open:${c.id}`).setLabel(c.label).setStyle(STYLES[c.style] ?? ButtonStyle.Primary);
      if (c.emoji) {
        try {
          b.setEmoji(c.emoji);
        } catch {
          /* invalid emoji: skip */
        }
      }
      row.addComponents(b);
    }
    rows.push(row);
  }
  return rows;
}

export async function publishPanel(
  guild: Guild,
  panel: Panel & { categories: PanelCategory[] },
  channel: TextBasedChannel,
): Promise<string> {
  if (panel.categories.length === 0) throw new Error('Add at least one category before publishing.');
  const settings = await getSettings(guild);
  const embed = brandEmbed(panel.color ?? settings.embedColor).setTitle(panel.title).setDescription(panel.description);
  if (panel.footer) embed.setFooter({ text: panel.footer });
  const catLines = panel.categories
    .sort((a, b) => a.position - b.position)
    .filter((c) => c.description)
    .map((c) => `${c.emoji ?? '•'} **${c.label}** — ${c.description}`);
  if (catLines.length) embed.addFields({ name: 'Categories', value: catLines.join('\n').slice(0, 1024) });

  const payload = { embeds: [embed], components: buildRows(panel.categories) };

  if (panel.messageId && panel.channelId === channel.id) {
    try {
      const existing = await channel.messages.fetch(panel.messageId);
      await existing.edit(payload);
      return existing.url;
    } catch {
      /* message gone: post a new one */
    }
  }
  // TextBasedChannel also includes PartialGroupDMChannel, which cannot send; narrow to channels the bot can post in.
  if (!channel.isSendable()) throw new Error('I cannot send messages in that channel.');
  const msg = await channel.send(payload);
  await prisma.panel.update({ where: { id: panel.id }, data: { channelId: channel.id, messageId: msg.id } });
  return msg.url;
}
