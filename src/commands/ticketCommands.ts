import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types';
import { ensureDeferred, respond } from '../lib/respond';
import { brandEmbed, errReply } from '../lib/embeds';
import { getSettings } from '../services/settings';
import { addUserToTicket, claimTicket, closeTicket, finishTicket, getTicketByChannel, reopenTicket } from '../services/tickets';

/** Runs a ticket action: defers, calls the service, and replies with the outcome. */
async function run(i: Parameters<Command['execute']>[0], fn: () => Promise<{ ok: boolean; message: string }>) {
  await ensureDeferred(i);
  const r = await fn();
  await i.editReply(r.ok ? `✅ ${r.message}` : `❌ ${r.message}`);
}

export const close: Command = {
  data: new SlashCommandBuilder()
    .setName('close')
    .setDescription('Close this ticket')
    .addStringOption((o) => o.setName('reason').setDescription('Why is it being closed?').setMaxLength(300))
    .setDMPermission(false),
  execute: (i) => run(i, () => closeTicket(i.guild, i.member, i.channelId, i.options.getString('reason'))),
};

export const reopen: Command = {
  data: new SlashCommandBuilder().setName('reopen').setDescription('Reopen this ticket (staff)').setDMPermission(false),
  execute: (i) => run(i, () => reopenTicket(i.guild, i.member, i.channelId)),
};

export const claim: Command = {
  data: new SlashCommandBuilder().setName('claim').setDescription('Claim this ticket (staff)').setDMPermission(false),
  execute: (i) => run(i, () => claimTicket(i.guild, i.member, i.channelId)),
};

export const finish: Command = {
  data: new SlashCommandBuilder().setName('finish').setDescription('Mark this ticket as completed and request a vouch (staff)').setDMPermission(false),
  execute: (i) => run(i, () => finishTicket(i.guild, i.member, i.channelId)),
};

export const ticket: Command = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Manage the current ticket')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('add').setDescription('Add a user to this ticket').addUserOption((o) => o.setName('user').setDescription('User to add').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove a user from this ticket').addUserOption((o) => o.setName('user').setDescription('User to remove').setRequired(true)))
    .addSubcommand((s) => s.setName('info').setDescription('Show info about this ticket')),
  async execute(i) {
    const sub = i.options.getSubcommand();
    if (sub === 'info') {
      const t = await getTicketByChannel(i.channelId);
      if (!t || t.guildId !== i.guildId) return void (await respond(i, errReply('This is not a ticket channel.')));
      const settings = await getSettings(i.guild);
      const embed = brandEmbed(settings.embedColor)
        .setTitle(`Ticket #${t.number}`)
        .addFields(
          { name: 'Status', value: t.status, inline: true },
          { name: 'Category', value: t.category?.label ?? 'N/A', inline: true },
          { name: 'Customer', value: `<@${t.openerId}>`, inline: true },
          { name: 'Helper', value: t.claimedById ? `<@${t.claimedById}>` : 'Unclaimed', inline: true },
          { name: 'Opened', value: `<t:${Math.floor(t.createdAt.getTime() / 1000)}:R>`, inline: true },
        );
      if (t.details) embed.addFields({ name: 'Details', value: t.details.slice(0, 1000) });
      return void (await respond(i, { embeds: [embed], flags: MessageFlags.Ephemeral }));
    }
    const user = i.options.getUser('user', true);
    await run(i, () => addUserToTicket(i.guild, i.member, i.channelId, user.id, sub === 'add'));
  },
};

