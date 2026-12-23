import { createServer } from 'node:http';
import { Client, Events, GatewayIntentBits, Partials } from 'discord.js';
import { env } from './lib/config';
import { logger } from './lib/logger';
import { prisma } from './lib/db';
import { registerCommands } from './commands';
import { registerInteractionHandler } from './events/interactionCreate';

const client = new Client({
  // MessageContent is a privileged intent: enable it in the Developer Portal (needed for transcripts).
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel],
});

registerInteractionHandler(client);

client.once(Events.ClientReady, async (c) => {
  logger.info(`Logged in as ${c.user.tag} in ${c.guilds.cache.size} server(s)`);
  for (const g of c.guilds.cache.values()) {
    await prisma.guild.upsert({ where: { id: g.id }, update: { name: g.name }, create: { id: g.id, name: g.name } }).catch((err) => logger.error({ err }, 'guild upsert failed'));
  }
});

client.on(Events.GuildCreate, async (g) => {
  await prisma.guild.upsert({ where: { id: g.id }, update: { name: g.name }, create: { id: g.id, name: g.name } }).catch((err) => logger.error({ err }, 'guild upsert failed'));
  await prisma.guildSettings.upsert({ where: { guildId: g.id }, update: {}, create: { guildId: g.id } }).catch(() => null);
  logger.info(`Joined guild ${g.name} (${g.id})`);
});

client.on(Events.Error, (err) => logger.error({ err }, 'Discord client error'));
client.on(Events.ShardDisconnect, (_e, id) => logger.warn(`Shard ${id} disconnected`));
client.on(Events.ShardReconnecting, (id) => logger.info(`Shard ${id} reconnecting`));

// Health check for Northflank: GET /health -> 200 when Discord + DB are up.
const server = createServer(async (req, res) => {
  if (req.url === '/health' || req.url === '/') {
    const discordOk = client.isReady();
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      /* db down */
    }
    res.writeHead(discordOk && dbOk ? 200 : 503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ discord: discordOk, database: dbOk }));
    return;
  }
  res.writeHead(404).end();
});

async function main() {
  await prisma.$connect();
  server.listen(env.PORT, '0.0.0.0', () => logger.info(`Health server on :${env.PORT}`));
  if (env.REGISTER_COMMANDS_ON_START !== 'false') {
    await registerCommands().catch((err) => logger.error({ err }, 'Command registration failed'));
  }
  await client.login(env.DISCORD_TOKEN);
}

async function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close();
  await client.destroy();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));

main().catch((err) => {
  logger.fatal({ err }, 'Fatal startup error');
  process.exit(1);
});
