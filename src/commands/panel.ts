import { ChannelType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types';
import { ensureDeferred, respond, TIMEOUT, withinBudget } from '../lib/respond';
import { prisma } from '../lib/db';
import { errReply, okReply } from '../lib/embeds';
import { isAdmin } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { getSettings } from '../services/settings';
import { publishPanel } from '../services/panels';

const panelOpt = (o: any) => o.setName('panel').setDescription('Panel name').setRequired(true).setAutocomplete(true);

export const panel: Command = {
  data: new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Create and publish ticket panels (admin)')
    .setDMPermission(false)
    .addSubcommand((s) =>
      s
        .setName('create')
        .setDescription('Create a new ticket panel')
        .addStringOption((o) => o.setName('name').setDescription('Internal name').setRequired(true).setMaxLength(50))
        .addStringOption((o) => o.setName('title').setDescription('Embed title').setRequired(true).setMaxLength(256))
        .addStringOption((o) => o.setName('description').setDescription('Embed description').setRequired(true).setMaxLength(2000))
        .addStringOption((o) => o.setName('footer').setDescription('Embed footer').setMaxLength(200))
        .addStringOption((o) => o.setName('color').setDescription('Hex color, e.g. #9D4EDD').setMaxLength(7)),
    )
    .addSubcommand((s) =>
      s
        .setName('add-category')
        .setDescription('Add a ticket button/category to a panel')
        .addStringOption(panelOpt)
        .addStringOption((o) => o.setName('label').setDescription('Button label').setRequired(true).setMaxLength(80))
        .addStringOption((o) => o.setName('emoji').setDescription('Button emoji'))
        .addStringOption((o) => o.setName('description').setDescription('Shown on the panel').setMaxLength(200))
        .addStringOption((o) =>
          o.setName('style').setDescription('Button color').addChoices(
            { name: 'Purple/Blue', value: 'PRIMARY' },
            { name: 'Grey', value: 'SECONDARY' },
            { name: 'Green', value: 'SUCCESS' },
            { name: 'Red', value: 'DANGER' },
          ),
        )
        .addStringOption((o) => o.setName('question').setDescription('Ask customers a question when opening (e.g. "Which game & what do you need?")').setMaxLength(45))
        .addRoleOption((o) => o.setName('role').setDescription('Extra staff role for this category'))
        .addChannelOption((o) => o.setName('discord-category').setDescription('Discord category to create tickets in').addChannelTypes(ChannelType.GuildCategory)),
    )
    .addSubcommand((s) =>
      s.setName('remove-category').setDescription('Remove a category from a panel').addStringOption(panelOpt).addStringOption((o) => o.setName('label').setDescription('Category label').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('publish')
        .setDescription('Post (or update) the panel in a channel')
        .addStringOption(panelOpt)
        .addChannelOption((o) => o.setName('channel').setDescription('Channel (defaults to here)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
    )
    .addSubcommand((s) => s.setName('delete').setDescription('Delete a panel').addStringOption(panelOpt))
    .addSubcommand((s) => s.setName('list').setDescription('List panels')),

  async autocomplete(i) {
    const focused = i.options.getFocused().toLowerCase();
    const panels = await withinBudget(prisma.panel.findMany({ where: { guildId: i.guildId }, select: { name: true }, take: 25 }), 2000);
    if (panels === TIMEOUT) return; // too slow to answer in time: let Discord show no suggestions rather than error
    await i.respond(panels.filter((p) => p.name.toLowerCase().includes(focused)).map((p) => ({ name: p.name, value: p.name })));
  },

  async execute(i) {
    const settings = await getSettings(i.guild);
    if (!isAdmin(i.member, settings)) return void (await respond(i, errReply('Only admins can manage panels.')));
    const sub = i.options.getSubcommand();
    const guildId = i.guildId;

    if (sub === 'list') {
      const panels = await prisma.panel.findMany({ where: { guildId }, include: { categories: true } });
      if (!panels.length) return void (await respond(i, errReply('No panels yet. Use `/panel create`.')));
      const text = panels.map((p) => `**${p.name}** — ${p.categories.length} categories${p.messageId ? ' • published' : ''}`).join('\n');
      return void (await respond(i, { content: text, flags: MessageFlags.Ephemeral }));
    }

    if (sub === 'create') {
      const name = i.options.getString('name', true);
      const color = i.options.getString('color');
      if (color && !/^#?[0-9a-fA-F]{6}$/.test(color)) return void (await respond(i, errReply('Color must be a hex like `#9D4EDD`.')));
      try {
        await prisma.panel.create({
          data: { guildId, name, title: i.options.getString('title', true), description: i.options.getString('description', true), footer: i.options.getString('footer'), color: color ? (color.startsWith('#') ? color : `#${color}`) : null },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') return void (await respond(i, errReply(`A panel named **${name}** already exists.`)));
        throw err;
      }
      await logActivity(guildId, 'PANEL_CREATED', i.user.id, { data: { name } });
      return void (await respond(i, okReply(`Panel **${name}** created. Add buttons with \`/panel add-category\`, then \`/panel publish\`.`)));
    }

    const name = i.options.getString('panel', true);
    const p = await prisma.panel.findUnique({ where: { guildId_name: { guildId, name } }, include: { categories: true } });
    if (!p) return void (await respond(i, errReply(`Panel **${name}** not found.`)));

    if (sub === 'add-category') {
      if (p.categories.length >= 25) return void (await respond(i, errReply('A panel can have at most 25 categories.')));
      const label = i.options.getString('label', true);
      const role = i.options.getRole('role');
      try {
        await prisma.panelCategory.create({
          data: {
            panelId: p.id,
            label,
            emoji: i.options.getString('emoji'),
            description: i.options.getString('description'),
            style: i.options.getString('style') ?? 'PRIMARY',
            formQuestion: i.options.getString('question'),
            staffRoleIds: role ? [role.id] : [],
            discordCategoryId: i.options.getChannel('discord-category')?.id ?? null,
            position: p.categories.length,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') return void (await respond(i, errReply(`**${label}** already exists on this panel.`)));
        throw err;
      }
      await logActivity(guildId, 'PANEL_CATEGORY_ADDED', i.user.id, { data: { panel: name, label } });
      return void (await respond(i, okReply(`Added **${label}** to **${name}**. Run \`/panel publish\` to update the posted panel.`)));
    }

    if (sub === 'remove-category') {
      const label = i.options.getString('label', true);
      const del = await prisma.panelCategory.deleteMany({ where: { panelId: p.id, label } });
      if (!del.count) return void (await respond(i, errReply(`No category **${label}** on this panel.`)));
      await logActivity(guildId, 'PANEL_CATEGORY_REMOVED', i.user.id, { data: { panel: name, label } });
      return void (await respond(i, okReply(`Removed **${label}**. Run \`/panel publish\` to update the posted panel.`)));
    }

    if (sub === 'delete') {
      await prisma.panel.delete({ where: { id: p.id } });
      await logActivity(guildId, 'PANEL_DELETED', i.user.id, { data: { name } });
      return void (await respond(i, okReply(`Panel **${name}** deleted. (The already-posted message stays until you delete it.)`)));
    }

    if (sub === 'publish') {
      await ensureDeferred(i);
      const target = i.options.getChannel('channel') ?? i.channel;
      const ch = target && 'send' in target ? target : null;
      if (!ch) return void (await i.editReply('❌ Pick a text channel.'));
      try {
        const url = await publishPanel(i.guild, p, ch as any);
        await logActivity(guildId, 'PANEL_PUBLISHED', i.user.id, { data: { name, channelId: ch.id } });
        await i.editReply(`✅ Panel published: ${url}`);
      } catch (err: any) {
        await i.editReply(`❌ ${err?.message ?? 'Could not publish the panel. Check my permissions in that channel.'}`);
      }
    }
  },
};
