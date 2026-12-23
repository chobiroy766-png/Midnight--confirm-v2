import { ChannelType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types';
import { ensureDeferred, respond } from '../lib/respond';
import { prisma } from '../lib/db';
import { brandEmbed, errReply, okReply } from '../lib/embeds';
import { isAdmin } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { getSettings } from '../services/settings';

const text = [ChannelType.GuildText, ChannelType.GuildAnnouncement] as const;

export const setup: Command = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Configure Midnight for this server (admin)')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('view').setDescription('Show current settings'))
    .addSubcommand((s) =>
      s
        .setName('role')
        .setDescription('Add or remove a staff/admin role')
        .addStringOption((o) => o.setName('type').setDescription('Role type').setRequired(true).addChoices({ name: 'Staff (helpers)', value: 'staff' }, { name: 'Admin', value: 'admin' }))
        .addStringOption((o) => o.setName('action').setDescription('Add or remove').setRequired(true).addChoices({ name: 'Add', value: 'add' }, { name: 'Remove', value: 'remove' }))
        .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('channels')
        .setDescription('Set ticket categories and log/vouch channels')
        .addChannelOption((o) => o.setName('tickets-category').setDescription('Category for open tickets').addChannelTypes(ChannelType.GuildCategory))
        .addChannelOption((o) => o.setName('closed-category').setDescription('Category for closed tickets').addChannelTypes(ChannelType.GuildCategory))
        .addChannelOption((o) => o.setName('logs').setDescription('Ticket log channel').addChannelTypes(...text))
        .addChannelOption((o) => o.setName('transcripts').setDescription('Transcript channel').addChannelTypes(...text))
        .addChannelOption((o) => o.setName('vouches').setDescription('Where vouches are published').addChannelTypes(...text)),
    )
    .addSubcommand((s) =>
      s
        .setName('options')
        .setDescription('Ticket behaviour')
        .addIntegerOption((o) => o.setName('max-open').setDescription('Max open tickets per user (0 = unlimited)').setMinValue(0).setMaxValue(10))
        .addStringOption((o) => o.setName('naming').setDescription('Channel name template: {number} {user} {category}').setMaxLength(60))
        .addBooleanOption((o) => o.setName('auto-vouch').setDescription('Ask for a vouch when a ticket is finished'))
        .addBooleanOption((o) => o.setName('dm-transcripts').setDescription('DM transcripts to the customer')),
    ),

  async execute(i) {
    const settings = await getSettings(i.guild);
    if (!isAdmin(i.member, settings)) return void (await respond(i, errReply('Only admins can use `/setup`.')));
    const sub = i.options.getSubcommand();
    const guildId = i.guildId;

    if (sub === 'view') {
      const ch = (id: string | null) => (id ? `<#${id}>` : 'Not set');
      const roles = (ids: string[]) => (ids.length ? ids.map((r) => `<@&${r}>`).join(' ') : 'None');
      const embed = brandEmbed(settings.embedColor)
        .setTitle('⚙️ Midnight settings')
        .addFields(
          { name: 'Staff roles', value: roles(settings.staffRoleIds) },
          { name: 'Admin roles', value: roles(settings.adminRoleIds) },
          { name: 'Tickets category', value: ch(settings.ticketCategoryId), inline: true },
          { name: 'Closed category', value: ch(settings.closedCategoryId), inline: true },
          { name: 'Logs', value: ch(settings.logChannelId), inline: true },
          { name: 'Transcripts', value: ch(settings.transcriptChannelId), inline: true },
          { name: 'Vouches', value: ch(settings.vouchChannelId), inline: true },
          { name: 'Max open / user', value: settings.maxOpenTickets === 0 ? 'Unlimited' : String(settings.maxOpenTickets), inline: true },
          { name: 'Naming', value: `\`${settings.namingTemplate}\``, inline: true },
          { name: 'Auto vouch request', value: settings.autoVouchRequest ? 'On' : 'Off', inline: true },
          { name: 'DM transcripts', value: settings.dmTranscripts ? 'On' : 'Off', inline: true },
        );
      return void (await respond(i, { embeds: [embed], flags: MessageFlags.Ephemeral }));
    }

    if (sub === 'role') {
      const type = i.options.getString('type', true);
      const add = i.options.getString('action', true) === 'add';
      const role = i.options.getRole('role', true);
      const key = type === 'staff' ? 'staffRoleIds' : 'adminRoleIds';
      const current = settings[key];
      const next = add ? [...new Set([...current, role.id])] : current.filter((r) => r !== role.id);
      await prisma.guildSettings.update({ where: { guildId }, data: { [key]: next } as never });
      await logActivity(guildId, 'SETTINGS_CHANGED', i.user.id, { data: { [key]: next } as never });
      return void (await respond(i, okReply(`${add ? 'Added' : 'Removed'} <@&${role.id}> ${add ? 'to' : 'from'} ${type} roles.`)));
    }

    if (sub === 'channels') {
      const data: Record<string, string> = {};
      const map: [string, string][] = [
        ['tickets-category', 'ticketCategoryId'],
        ['closed-category', 'closedCategoryId'],
        ['logs', 'logChannelId'],
        ['transcripts', 'transcriptChannelId'],
        ['vouches', 'vouchChannelId'],
      ];
      for (const [opt, col] of map) {
        const c = i.options.getChannel(opt);
        if (c) data[col] = c.id;
      }
      if (!Object.keys(data).length) return void (await respond(i, errReply('Pick at least one channel.')));
      await prisma.guildSettings.update({ where: { guildId }, data: data as never });
      await logActivity(guildId, 'SETTINGS_CHANGED', i.user.id, { data });
      return void (await respond(i, okReply('Channel settings updated.')));
    }

    if (sub === 'options') {
      const data: Record<string, string | number | boolean> = {};
      const max = i.options.getInteger('max-open');
      const naming = i.options.getString('naming');
      const auto = i.options.getBoolean('auto-vouch');
      const dm = i.options.getBoolean('dm-transcripts');
      if (max !== null) data.maxOpenTickets = max;
      if (naming) data.namingTemplate = naming;
      if (auto !== null) data.autoVouchRequest = auto;
      if (dm !== null) data.dmTranscripts = dm;
      if (!Object.keys(data).length) return void (await respond(i, errReply('Pick at least one option.')));
      await prisma.guildSettings.update({ where: { guildId }, data: data as never });
      await logActivity(guildId, 'SETTINGS_CHANGED', i.user.id, { data });
      return void (await respond(i, okReply('Options updated.')));
    }
  },
};
