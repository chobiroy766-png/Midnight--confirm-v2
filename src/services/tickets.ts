import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Guild,
  GuildMember,
  OverwriteResolvable,
  PermissionFlagsBits,
  TextChannel,
} from 'discord.js';
import { prisma } from '../lib/db';
import { logger } from '../lib/logger';
import { brandEmbed } from '../lib/embeds';
import { isStaff } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { getSettings } from './settings';
import { buildTranscript } from './transcripts';
import { sendLog, sendTranscriptLog } from './logs';
import { sendVouchRequest } from './vouches';

export type Result = { ok: boolean; message: string };
const fail = (message: string): Result => ({ ok: false, message });
const good = (message: string): Result => ({ ok: true, message });

export const openControls = () =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId('t:claim').setLabel('Claim').setEmoji('🙋').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('t:finish').setLabel('Finish').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('t:close').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  );

export const closedControls = () =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId('t:reopen').setLabel('Reopen').setEmoji('🔓').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('t:delete').setLabel('Delete').setEmoji('🗑️').setStyle(ButtonStyle.Danger),
  );

export const getTicketByChannel = (channelId: string) =>
  prisma.ticket.findUnique({ where: { channelId }, include: { category: true, vouch: { select: { id: true } } } });

function channelName(template: string, number: number, member: GuildMember, categoryLabel?: string) {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (
    clean(
      template
        .replace('{number}', String(number).padStart(4, '0'))
        .replace('{user}', clean(member.user.username))
        .replace('{category}', clean(categoryLabel ?? 'ticket')),
    ).slice(0, 90) || `ticket-${number}`
  );
}

export async function createTicketFromPanel(
  guild: Guild,
  member: GuildMember,
  categoryId: string,
  details: string | null,
): Promise<Result & { channelId?: string }> {
  const settings = await getSettings(guild);
  const category = await prisma.panelCategory.findUnique({ where: { id: categoryId }, include: { panel: true } });
  if (!category || category.panel.guildId !== guild.id) return fail('This ticket category no longer exists.');

  if (settings.maxOpenTickets > 0) {
    const open = await prisma.ticket.findFirst({
      where: { guildId: guild.id, openerId: member.id, status: 'OPEN' },
      select: { channelId: true },
    });
    const count = await prisma.ticket.count({ where: { guildId: guild.id, openerId: member.id, status: 'OPEN' } });
    if (count >= settings.maxOpenTickets && open) {
      return fail(`You already have an open ticket: <#${open.channelId}>.`);
    }
  }

  const { ticketCounter: number } = await prisma.guildSettings.update({
    where: { guildId: guild.id },
    data: { ticketCounter: { increment: 1 } },
    select: { ticketCounter: true },
  });

  const staffRoles = [...new Set([...settings.staffRoleIds, ...settings.adminRoleIds, ...category.staffRoleIds])];
  const me = guild.members.me!;
  const overwrites: OverwriteResolvable[] = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: member.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles],
    },
    {
      id: me.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles],
    },
    ...staffRoles
      .filter((id) => guild.roles.cache.has(id))
      .map((id) => ({
        id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles],
      })),
  ];

  const parentId = category.discordCategoryId ?? settings.ticketCategoryId ?? undefined;
  let channel: TextChannel;
  try {
    channel = await guild.channels.create({
      name: channelName(settings.namingTemplate, number, member, category.label),
      type: ChannelType.GuildText,
      parent: parentId && guild.channels.cache.has(parentId) ? parentId : undefined,
      permissionOverwrites: overwrites,
      topic: `Ticket #${number} • ${category.label} • opener: ${member.user.tag} (${member.id})`,
    });
  } catch (err) {
    logger.error({ err }, 'Failed to create ticket channel');
    return fail('I could not create the ticket channel. Check that I have **Manage Channels** permission.');
  }

  try {
    await prisma.ticket.create({
      data: { number, guildId: guild.id, channelId: channel.id, categoryId: category.id, openerId: member.id, details },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to save ticket; cleaning up channel');
    await channel.delete('Ticket DB write failed').catch(() => null);
    return fail('Something went wrong saving your ticket. Please try again.');
  }

  const embed = brandEmbed(settings.embedColor)
    .setTitle(`${category.emoji ? category.emoji + ' ' : ''}${category.label} • Ticket #${number}`)
    .setDescription(settings.welcomeMessage)
    .addFields({ name: 'Customer', value: `<@${member.id}>`, inline: true }, { name: 'Status', value: 'Open', inline: true });
  if (details) embed.addFields({ name: category.formQuestion ?? 'Details', value: details.slice(0, 1000) });

  const pings = staffRoles.length ? staffRoles.map((r) => `<@&${r}>`).join(' ') : '';
  await channel
    .send({
      content: `<@${member.id}> ${pings}`.trim(),
      embeds: [embed],
      components: [openControls()],
      allowedMentions: { users: [member.id], roles: staffRoles },
    })
    .catch((err) => logger.warn({ err }, 'Failed to send ticket welcome message'));

  await logActivity(guild.id, 'TICKET_OPENED', member.id, { ticketId: (await getTicketByChannel(channel.id))?.id, data: { number, category: category.label } });
  await sendLog(
    guild,
    settings,
    brandEmbed(settings.embedColor).setTitle('Ticket opened').setDescription(`#${number} • <#${channel.id}> by <@${member.id}> (${category.label})`),
  );
  return { ...good(`Your ticket has been created: <#${channel.id}>`), channelId: channel.id };
}

export async function claimTicket(guild: Guild, member: GuildMember, channelId: string): Promise<Result> {
  const settings = await getSettings(guild);
  const ticket = await getTicketByChannel(channelId);
  if (!ticket || ticket.guildId !== guild.id) return fail('This is not a ticket channel.');
  if (!isStaff(member, settings, ticket.category?.staffRoleIds)) return fail('Only staff can claim tickets.');
  if (ticket.status !== 'OPEN') return fail('This ticket is not open.');
  if (ticket.claimedById === member.id) return fail('You already claimed this ticket.');

  await prisma.$transaction([
    prisma.ticketAssignment.updateMany({ where: { ticketId: ticket.id, releasedAt: null }, data: { releasedAt: new Date() } }),
    prisma.ticketAssignment.create({ data: { ticketId: ticket.id, staffId: member.id } }),
    prisma.ticket.update({ where: { id: ticket.id }, data: { claimedById: member.id } }),
  ]);
  await logActivity(guild.id, 'TICKET_CLAIMED', member.id, { ticketId: ticket.id });

  const ch = guild.channels.cache.get(channelId);
  if (ch?.isTextBased()) {
    await ch.send({ embeds: [brandEmbed(settings.embedColor).setDescription(`🙋 <@${member.id}> has claimed this ticket and will be your helper.`)], allowedMentions: { parse: [] } }).catch(() => null);
  }
  await sendLog(guild, settings, brandEmbed(settings.embedColor).setTitle('Ticket claimed').setDescription(`#${ticket.number} <#${channelId}> claimed by <@${member.id}>`));
  return good('You claimed this ticket.');
}

async function finalize(
  guild: Guild,
  member: GuildMember,
  channelId: string,
  status: 'CLOSED' | 'FINISHED',
  reason?: string | null,
): Promise<Result> {
  const settings = await getSettings(guild);
  const ticket = await getTicketByChannel(channelId);
  if (!ticket || ticket.guildId !== guild.id) return fail('This is not a ticket channel.');
  const staff = isStaff(member, settings, ticket.category?.staffRoleIds);
  if (status === 'FINISHED' && !staff) return fail('Only staff can finish tickets.');
  if (status === 'CLOSED' && !staff && member.id !== ticket.openerId) return fail('Only staff or the ticket opener can close this ticket.');
  if (ticket.status !== 'OPEN') return fail('This ticket is already closed.');

  const channel = guild.channels.cache.get(channelId);
  if (!channel || channel.type !== ChannelType.GuildText) return fail('Ticket channel not found.');

  const now = new Date();
  const helperId = ticket.claimedById ?? (status === 'FINISHED' ? member.id : null);
  const updated = await prisma.ticket.updateMany({
    where: { id: ticket.id, status: 'OPEN' },
    data: {
      status,
      closedAt: now,
      closedById: member.id,
      closeReason: reason ?? null,
      claimedById: helperId,
      ...(status === 'FINISHED' ? { finishedAt: now } : {}),
    },
  });
  if (updated.count === 0) return fail('This ticket is already closed.');
  if (status === 'FINISHED' && !ticket.claimedById) {
    await prisma.ticketAssignment.create({ data: { ticketId: ticket.id, staffId: member.id } }).catch(() => null);
  }

  // Transcript (non-fatal if it fails)
  let file: AttachmentBuilder | null = null;
  try {
    const { html, count } = await buildTranscript(channel, `Ticket #${ticket.number}`);
    await prisma.transcript.upsert({
      where: { ticketId: ticket.id },
      update: { html, messageCount: count },
      create: { ticketId: ticket.id, html, messageCount: count },
    });
    file = new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: `transcript-${ticket.number}.html` });
  } catch (err) {
    logger.error({ err, ticket: ticket.id }, 'Transcript generation failed');
  }

  const verb = status === 'FINISHED' ? 'finished' : 'closed';
  const logEmbed = brandEmbed(settings.embedColor)
    .setTitle(`Ticket ${verb}`)
    .setDescription(`#${ticket.number} • opener <@${ticket.openerId}> • ${verb} by <@${member.id}>${helperId ? ` • helper <@${helperId}>` : ''}${reason ? `\nReason: ${reason}` : ''}`);
  if (file) await sendTranscriptLog(guild, settings, logEmbed, file);
  else await sendLog(guild, settings, logEmbed);

  if (settings.dmTranscripts && file) {
    const opener = await guild.client.users.fetch(ticket.openerId).catch(() => null);
    await opener
      ?.send({ content: `Here is the transcript of your ticket **#${ticket.number}** in **${guild.name}**.`, files: [new AttachmentBuilder(file.attachment as Buffer, { name: file.name ?? 'transcript.html' })] })
      .catch(() => null);
  }

  // Lock + move
  await channel.permissionOverwrites.edit(ticket.openerId, { SendMessages: false }).catch(() => null);
  if (settings.closedCategoryId && guild.channels.cache.has(settings.closedCategoryId)) {
    await channel.setParent(settings.closedCategoryId, { lockPermissions: false }).catch(() => null);
  }

  await channel
    .send({
      embeds: [
        brandEmbed(settings.embedColor)
          .setTitle(status === 'FINISHED' ? '✅ Ticket finished' : '🔒 Ticket closed')
          .setDescription(`${settings.closeMessage}${reason ? `\n**Reason:** ${reason}` : ''}`)
          .addFields({ name: 'By', value: `<@${member.id}>`, inline: true }),
      ],
      components: [closedControls()],
      allowedMentions: { parse: [] },
    })
    .catch(() => null);

  await logActivity(guild.id, status === 'FINISHED' ? 'TICKET_FINISHED' : 'TICKET_CLOSED', member.id, { ticketId: ticket.id, data: { reason: reason ?? null } });

  if (status === 'FINISHED' && settings.autoVouchRequest && helperId) {
    await sendVouchRequest(guild, channel, { id: ticket.id, number: ticket.number, openerId: ticket.openerId, helperId }, settings);
  }
  return good(`Ticket ${verb}.`);
}

export const closeTicket = (g: Guild, m: GuildMember, channelId: string, reason?: string | null) => finalize(g, m, channelId, 'CLOSED', reason);
export const finishTicket = (g: Guild, m: GuildMember, channelId: string) => finalize(g, m, channelId, 'FINISHED');

export async function reopenTicket(guild: Guild, member: GuildMember, channelId: string): Promise<Result> {
  const settings = await getSettings(guild);
  const ticket = await getTicketByChannel(channelId);
  if (!ticket || ticket.guildId !== guild.id) return fail('This is not a ticket channel.');
  if (!isStaff(member, settings, ticket.category?.staffRoleIds)) return fail('Only staff can reopen tickets.');
  if (ticket.status === 'OPEN') return fail('This ticket is already open.');
  if (ticket.vouch) return fail('This ticket already has a vouch and cannot be reopened.');

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'OPEN', closedAt: null, closedById: null, finishedAt: null, closeReason: null },
  });
  const channel = guild.channels.cache.get(channelId);
  if (channel?.type === ChannelType.GuildText) {
    await channel.permissionOverwrites.edit(ticket.openerId, { SendMessages: true }).catch(() => null);
    const parentId = ticket.category?.discordCategoryId ?? settings.ticketCategoryId ?? null;
    await channel.setParent(parentId && guild.channels.cache.has(parentId) ? parentId : null, { lockPermissions: false }).catch(() => null);
    await channel
      .send({
        content: `<@${ticket.openerId}>`,
        embeds: [brandEmbed(settings.embedColor).setDescription(`🔓 Ticket reopened by <@${member.id}>.`)],
        components: [openControls()],
        allowedMentions: { users: [ticket.openerId] },
      })
      .catch(() => null);
  }
  await logActivity(guild.id, 'TICKET_REOPENED', member.id, { ticketId: ticket.id });
  await sendLog(guild, settings, brandEmbed(settings.embedColor).setTitle('Ticket reopened').setDescription(`#${ticket.number} <#${channelId}> by <@${member.id}>`));
  return good('Ticket reopened.');
}

export async function deleteTicketChannel(guild: Guild, member: GuildMember, channelId: string): Promise<Result> {
  const settings = await getSettings(guild);
  const ticket = await getTicketByChannel(channelId);
  if (!ticket || ticket.guildId !== guild.id) return fail('This is not a ticket channel.');
  if (!isStaff(member, settings, ticket.category?.staffRoleIds)) return fail('Only staff can delete tickets.');
  if (ticket.status === 'OPEN') return fail('Close the ticket before deleting it.');
  await logActivity(guild.id, 'TICKET_DELETED', member.id, { ticketId: ticket.id });
  setTimeout(() => {
    guild.channels.delete(channelId, `Ticket deleted by ${member.user.tag}`).catch((err) => logger.warn({ err }, 'Failed to delete ticket channel'));
  }, 5000);
  return good('Deleting this channel in 5 seconds. The transcript is saved.');
}

export async function addUserToTicket(guild: Guild, member: GuildMember, channelId: string, userId: string, add: boolean): Promise<Result> {
  const settings = await getSettings(guild);
  const ticket = await getTicketByChannel(channelId);
  if (!ticket || ticket.guildId !== guild.id) return fail('This is not a ticket channel.');
  if (!isStaff(member, settings, ticket.category?.staffRoleIds)) return fail('Only staff can manage ticket members.');
  if (!add && userId === ticket.openerId) return fail('You cannot remove the ticket opener.');
  const channel = guild.channels.cache.get(channelId);
  if (channel?.type !== ChannelType.GuildText) return fail('Ticket channel not found.');
  if (add) {
    await channel.permissionOverwrites.edit(userId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
  } else {
    await channel.permissionOverwrites.delete(userId);
  }
  await logActivity(guild.id, add ? 'TICKET_USER_ADDED' : 'TICKET_USER_REMOVED', member.id, { ticketId: ticket.id, targetId: userId });
  return good(`${add ? 'Added' : 'Removed'} <@${userId}> ${add ? 'to' : 'from'} this ticket.`);
}
