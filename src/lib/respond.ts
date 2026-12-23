import { MessageFlags } from 'discord.js';
import type { InteractionEditReplyOptions, InteractionReplyOptions, RepliableInteraction } from 'discord.js';

/** Discord error codes that mean "this interaction can no longer be answered / was already answered". */
const ACK_ERROR_CODES = new Set([10062, 10015, 40060]);
export const isAckError = (err: unknown): boolean => ACK_ERROR_CODES.has((err as { code?: number } | null)?.code ?? -1);

/**
 * Acknowledges the interaction (shows "Midnight is thinking…") if it has not been answered yet.
 * Safe to call more than once. Must be called within 3 seconds of the interaction being created.
 */
export async function ensureDeferred(i: RepliableInteraction, visibility: 'ephemeral' | 'public' = 'ephemeral'): Promise<void> {
  if (i.deferred || i.replied) return;
  await i.deferReply(visibility === 'ephemeral' ? { flags: MessageFlags.Ephemeral } : {});
}

/**
 * Sends a response whether or not the interaction was already deferred/replied:
 *  - not acknowledged yet  -> reply()
 *  - deferred, no reply yet -> editReply() (the "thinking…" message becomes the answer)
 *  - already replied        -> followUp()
 * Ephemeral visibility is fixed when the interaction is deferred, so `flags` is ignored when editing.
 */
export async function respond(i: RepliableInteraction, payload: InteractionReplyOptions) {
  if (i.deferred && !i.replied) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { flags, ephemeral, ...rest } = payload as InteractionReplyOptions & { ephemeral?: boolean };
    return i.editReply(rest as InteractionEditReplyOptions);
  }
  if (i.replied || i.deferred) return i.followUp(payload);
  return i.reply(payload);
}

export const TIMEOUT: unique symbol = Symbol('timeout');

/**
 * Resolves with the promise's value, or TIMEOUT if it takes longer than `ms`.
 * Used for the few interactions that must answer with a modal (which cannot be deferred first):
 * if the database is slow we fall back to deferring instead of letting Discord expire the interaction.
 * The original promise keeps running and is still awaitable; its rejection is never "unhandled".
 */
export async function withinBudget<T>(promise: Promise<T>, ms = 2000): Promise<T | typeof TIMEOUT> {
  promise.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMEOUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
