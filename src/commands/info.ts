import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types';
import { ensureDeferred, respond } from '../lib/respond';
import { prisma } from '../lib/db';
import { env } from '../lib/config';
import { brandEmbed, errReply } from '../lib/embeds';
import { isStaff } from '../lib/permissions';
import { getSettings } from '../services/settings';

export const help: Command = {
  data: new SlashCommandBuilder().setName('help').setDescription('Show Midnight commands').setDMPermission(false),
  async execute(i) {
    const settings = await getSettings(i.guild);
    const embed = brandEmbed(settings.embedColor)
      .setTitle('🌙 Midnight — Help')
      .setDescription('Open a ticket from the ticket panel, then leave a vouch when your carry is done.')
      .addFields(
        { name: 'Everyone', value: '`/close` close your ticket\n`/vouch` leave a vouch\n`/vouches stats` · `/vouches leaderboard`\n`/help`' },
        { name: 'Staff', value: '`/claim` · `/finish` · `/reopen`\n`/ticket add|remove|info`\n`/vouches remove|restore`\n`/dashboard`' },
        { name: 'Admins', value: '`/setup view|role|channels|options`\n`/panel create|add-category|remove-category|publish|delete|list`' },
      );
    await respond(i, { embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};

export const dashboard: Command = {
  data: new SlashCommandBuilder().setName('dashboard').setDescription('Open the Midnight dashboard (staff)').setDMPermission(false),
  async execute(i) {
    const settings = await getSettings(i.guild);
    if (!isStaff(i.member, settings)) return void (await respond(i, errReply('Only staff can use the dashboard.')));
    const g = i.guildId;
    const [open, closed, finished, vouchAgg, helpers] = await Promise.all([
      prisma.ticket.count({ where: { guildId: g, status: 'OPEN' } }),
      prisma.ticket.count({ where: { guildId: g, status: 'CLOSED' } }),
      prisma.ticket.count({ where: { guildId: g, status: 'FINISHED' } }),
      prisma.vouch.aggregate({ where: { guildId: g, status: 'PUBLISHED' }, _count: true, _avg: { rating: true } }),
      prisma.ticket.groupBy({ by: ['claimedById'], where: { guildId: g, claimedById: { not: null } } }),
    ]);
    const embed = brandEmbed(settings.embedColor)
      .setTitle('🌙 Midnight Dashboard')
      .setDescription('Manage panels, settings, tickets, vouches and staff from the web dashboard.')
      .addFields(
        { name: 'Open tickets', value: String(open), inline: true },
        { name: 'Closed', value: String(closed), inline: true },
        { name: 'Finished', value: String(finished), inline: true },
        { name: 'Vouches', value: String(vouchAgg._count), inline: true },
        { name: 'Avg rating', value: vouchAgg._count ? vouchAgg._avg.rating!.toFixed(2) : 'N/A', inline: true },
        { name: 'Active helpers', value: String(helpers.length), inline: true },
      );
    const url = `${env.DASHBOARD_URL.replace(/\/$/, '')}/dashboard/${g}`;
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel('Open Dashboard').setStyle(ButtonStyle.Link).setURL(url),
    );
    await respond(i, { embeds: [embed], components: [row], flags: MessageFlags.Ephemeral });
  },
};
