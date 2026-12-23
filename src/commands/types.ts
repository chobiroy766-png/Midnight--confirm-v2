import type { AutocompleteInteraction, ChatInputCommandInteraction, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

/** How the dispatcher acknowledges a command before running it. 'none' = the command answers itself (e.g. opens a modal). */
export type DeferMode = 'ephemeral' | 'public' | 'none';

export interface Command {
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  /** Defaults to 'ephemeral'. The dispatcher defers BEFORE execute() runs, so slow database work can never miss Discord's 3-second window. */
  defer?: DeferMode | ((i: ChatInputCommandInteraction<'cached'>) => DeferMode);
  execute(i: ChatInputCommandInteraction<'cached'>): Promise<void>;
  autocomplete?(i: AutocompleteInteraction<'cached'>): Promise<void>;
}
