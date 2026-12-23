import { z } from 'zod';
import { ApiError, guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { patchMessage, postMessage } from '@/lib/discord';
import { buildPanelMessage } from '@/lib/panel-message';
import { assertGuildRefs, snowflake } from '@/lib/validation';

export const dynamic = 'force-dynamic';
type P = { guildId: string; panelId: string };

export const POST = guildRoute<P>('admin', async ({ req, guildId, params, session }) => {
  const { channelId } = z.object({ channelId: snowflake }).parse(await req.json());
  await assertGuildRefs(guildId, { textChannels: [channelId] });
  const panel = await prisma.panel.findFirst({ where: { id: params.panelId, guildId }, include: { categories: true } });
  if (!panel) throw new ApiError(404, 'Panel not found');
  if (panel.categories.length === 0) throw new ApiError(400, 'Add at least one category before publishing');
  const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
  const body = buildPanelMessage(panel, settings?.embedColor ?? '#9D4EDD');

  let messageId: string | null = null;
  if (panel.messageId && panel.channelId === channelId) {
    try {
      messageId = (await patchMessage(channelId, panel.messageId, body)).id;
    } catch {
      messageId = null; // message was deleted: post a fresh one
    }
  }
  if (!messageId) messageId = (await postMessage(channelId, body)).id;

  await prisma.panel.update({ where: { id: panel.id }, data: { channelId, messageId } });
  await logActivity(guildId, 'PANEL_PUBLISHED', session.userId, { data: { source: 'dashboard', name: panel.name, channelId } });
  return { url: `https://discord.com/channels/${guildId}/${channelId}/${messageId}` };
});
