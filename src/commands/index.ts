import { Collection, REST, Routes } from 'discord.js';
import type { Command } from './types';
import { claim, close, finish, reopen, ticket } from './ticketCommands';
import { vouch, vouches } from './vouchCommands';
import { panel } from './panel';
import { setup } from './setup';
import { dashboard, help } from './info';
import { env } from '../lib/config';
import { logger } from '../lib/logger';

const list: Command[] = [panel, ticket, close, reopen, claim, finish, vouch, vouches, help, setup, dashboard];
export const commands = new Collection<string, Command>(list.map((c) => [c.data.name, c] as [string, Command]));

export async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);
  const body = list.map((c) => c.data.toJSON());
  if (env.DEV_GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID), { body });
    logger.info(`Registered ${body.length} commands to dev guild ${env.DEV_GUILD_ID}`);
  } else {
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body });
    logger.info(`Registered ${body.length} global commands`);
  }
}
