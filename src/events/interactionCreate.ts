import {
  ActionRowBuilder,
  ButtonInteraction,
  Client,
  Events,
  Interaction,
  MessageFlags,
  ModalBuilder,
  ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { commands } from '../commands';
import { prisma } from '../lib/db';
import { logger } from '../lib/logger';
import { errReply } from '../lib/embeds';
import { ensureDeferred, isAckError, respond, TIMEOUT, withinBudget } from '../lib/respond';
import type { DeferMode } from '../commands/types';
import { claimTicket, closeTicket, createTicketFromPanel, deleteTicketChannel, finishTicket, reopenTicket } from '../services/tickets';
import { openVouchModal, submitVouch } from '../services/vouches';

async function ticketButton(i: ButtonInteraction<'cached'>, fn: () => Promise<{ ok: boolean; message: string }>) {
  await ensureDeferred(i); // acknowledge first: everything below touches the database / Discord
  const r = await fn();
  await i.editReply(r.ok ? `✅ ${r.message}` : `❌ ${r.message}`);
}

async function handleButton(i: ButtonInteraction) {
  if (!i.inCachedGuild()) return;
  const id = i.customId;
  if (id === 't:claim') return ticketButton(i, () => claimTicket(i.guild, i.member, i.channelId));
  if (id === 't:close') return ticketButton(i, () => closeTicket(i.guild, i.member, i.channelId));
  if (id === 't:finish') return ticketButton(i, () => finishTicket(i.guild, i.member, i.channelId));
  if (id === 't:reopen') return ticketButton(i, () => reopenTicket(i.guild, i.member, i.channelId));
  if (id === 't:delete') return ticketButton(i, () => deleteTicketChannel(i.guild, i.member, i.channelId));

  if (id.startsWith('p:open:')) {
    const categoryId = id.slice('p:open:'.length);
    // A modal must be the FIRST response, so we cannot defer before knowing whether this category asks a question.
    // Give the lookup 2s; if the database is slow, defer instead so the interaction can never expire.
    const lookup = prisma.panelCategory.findUnique({ where: { id: categoryId } });
    const cat = await withinBudget(lookup);

    if (cat === TIMEOUT) {
      await ensureDeferred(i);
      const late = await lookup;
      if (!late) return void (await i.editReply('❌ This ticket category no longer exists.'));
      if (late.formQuestion) return void (await i.editReply('⏳ Midnight was busy for a moment. Please press the button again.'));
      const r = await createTicketFromPanel(i.guild, i.member, late.id, null);
      return void (await i.editReply(r.ok ? `✅ ${r.message}` : `❌ ${r.message}`));
    }
    if (!cat) return void (await respond(i, errReply('This ticket category no longer exists.')));

    if (cat.formQuestion) {
      const modal = new ModalBuilder().setCustomId(`p:modal:${cat.id}`).setTitle(cat.label.slice(0, 45));
      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder().setCustomId('details').setLabel(cat.formQuestion.slice(0, 45)).setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000),
        ),
      );
      return void (await i.showModal(modal));
    }
    await ensureDeferred(i);
    const r = await createTicketFromPanel(i.guild, i.member, cat.id, null);
    return void (await i.editReply(r.ok ? `✅ ${r.message}` : `❌ ${r.message}`));
  }

  if (id.startsWith('v:open:')) return void (await openVouchModal(i, id.slice('v:open:'.length)));
}

async function handleModal(i: ModalSubmitInteraction) {
  const id = i.customId;
  if (id.startsWith('p:modal:')) {
    if (!i.inCachedGuild()) return;
    await ensureDeferred(i);
    const r = await createTicketFromPanel(i.guild, i.member, id.slice('p:modal:'.length), i.fields.getTextInputValue('details'));
    return void (await i.editReply(r.ok ? `✅ ${r.message}` : `❌ ${r.message}`));
  }
  if (id.startsWith('v:modal:')) return submitVouch(i, id.slice('v:modal:'.length));
}

function describe(i: Interaction) {
  return {
    interactionId: i.id,
    type: i.type,
    customId: 'customId' in i ? i.customId : undefined,
    command: 'commandName' in i ? i.commandName : undefined,
    guildId: i.guildId ?? undefined,
    ageMs: Date.now() - i.createdTimestamp,
  };
}

/** Logs the real error, then tells the user something went wrong (unless the interaction can no longer be answered). */
async function reportFailure(i: Interaction, err: unknown) {
  if (isAckError(err)) {
    // 10062 Unknown interaction / 40060 already acknowledged: nothing can be sent to the user. Logged, not hidden.
    logger.warn({ err, ...describe(i) }, 'Interaction expired or was already acknowledged');
    return;
  }
  logger.error({ err, ...describe(i) }, 'Interaction failed');
  if (!i.isRepliable()) return;
  const text = '❌ Something went wrong. Please try again in a moment.';
  try {
    if (i.deferred && !i.replied) await i.editReply({ content: text, embeds: [], components: [] });
    else if (i.replied || i.deferred) await i.followUp({ content: text, flags: MessageFlags.Ephemeral });
    else await i.reply({ content: text, flags: MessageFlags.Ephemeral });
  } catch (sendErr) {
    if (!isAckError(sendErr)) logger.warn({ err: sendErr, ...describe(i) }, 'Could not report failure to user');
  }
}

export function registerInteractionHandler(client: Client) {
  client.on(Events.InteractionCreate, async (i: Interaction) => {
    try {
      if (i.isChatInputCommand()) {
        if (!i.inCachedGuild()) return void (await i.reply({ content: 'Midnight only works in servers.', flags: MessageFlags.Ephemeral }));
        const cmd = commands.get(i.commandName);
        if (!cmd) return void (await i.reply({ content: '❌ Unknown command.', flags: MessageFlags.Ephemeral }));
        // Acknowledge IMMEDIATELY, before any database or Discord work, so the 3-second window cannot be missed.
        const mode: DeferMode = typeof cmd.defer === 'function' ? cmd.defer(i) : cmd.defer ?? 'ephemeral';
        if (mode !== 'none') await ensureDeferred(i, mode);
        await cmd.execute(i);
      } else if (i.isAutocomplete()) {
        if (i.inCachedGuild()) await commands.get(i.commandName)?.autocomplete?.(i);
      } else if (i.isButton()) {
        await handleButton(i);
      } else if (i.isModalSubmit()) {
        await handleModal(i);
      }
    } catch (err) {
      await reportFailure(i, err);
    }
  });
}
