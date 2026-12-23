import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types';
import { ensureDeferred, respond } from '../lib/respond';
import { brandEmbed, errReply, stars } from '../lib/embeds';
import { getSettings } from '../services/settings';
import { helperStats, leaderboard, moderateVouch, openVouchModal } from '../services/vouches';

export const vouch: Command = {
  data: new SlashCommandBuilder().setName('vouch').setDescription('Leave a vouch for your most recent completed ticket').setDMPermission(false),
  defer: 'none', // opens a modal: modals must be the first response, so this command answers itself
  execute: async (i) => void (await openVouchModal(i)),
};

export const vouches: Command = {
  defer: (i) => (['stats', 'leaderboard'].includes(i.options.getSubcommand()) ? 'public' : 'ephemeral'),
  data: new SlashCommandBuilder()
    .setName('vouches')
    .setDescription('View helper vouches')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('stats').setDescription("Show a helper's vouch stats").addUserOption((o) => o.setName('helper').setDescription('Helper (defaults to you)')))
    .addSubcommand((s) => s.setName('leaderboard').setDescription('Top helpers by vouches'))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove a vouch (staff)').addIntegerOption((o) => o.setName('ticket').setDescription('Ticket number').setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName('restore').setDescription('Restore a removed vouch (staff)').addIntegerOption((o) => o.setName('ticket').setDescription('Ticket number').setRequired(true).setMinValue(1))),
  async execute(i) {
    const sub = i.options.getSubcommand();
    const settings = await getSettings(i.guild);

    if (sub === 'stats') {
      const user = i.options.getUser('helper') ?? i.user;
      const s = await helperStats(i.guildId, user.id);
      const embed = brandEmbed(settings.embedColor)
        .setTitle(`Vouches • ${user.username}`)
        .setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: 'Total vouches', value: String(s.count), inline: true },
          { name: 'Average rating', value: s.count ? `${s.avg.toFixed(2)} / 5` : 'N/A', inline: true },
          { name: 'Carries finished', value: String(s.handled), inline: true },
        );
      if (s.recent.length) {
        embed.addFields({
          name: 'Recent',
          value: s.recent.map((v) => `${stars(v.rating)} **#${v.ticket.number}** — ${v.review.slice(0, 80)}`).join('\n').slice(0, 1024),
        });
      }
      return void (await respond(i, { embeds: [embed] }));
    }

    if (sub === 'leaderboard') {
      const rows = await leaderboard(i.guildId);
      if (!rows.length) return void (await respond(i, errReply('No vouches yet.')));
      const desc = rows
        .map((r, idx) => `**${idx + 1}.** <@${r.helperId}> — ${r._count._all} vouches • ${(r._avg.rating ?? 0).toFixed(2)}★`)
        .join('\n');
      return void (await respond(i, { embeds: [brandEmbed(settings.embedColor).setTitle('🏆 Helper leaderboard').setDescription(desc)], allowedMentions: { parse: [] } }));
    }

    const ticketNumber = i.options.getInteger('ticket', true);
    const msg = await moderateVouch(i.guild, i.member, ticketNumber, sub === 'remove');
    await respond(i, { content: msg, flags: MessageFlags.Ephemeral });
  },
};
