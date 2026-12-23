import { z } from 'zod';
import { ApiError, guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { deleteMessage } from '@/lib/discord';

export const dynamic = 'force-dynamic';
type P = { guildId: string; vouchId: string };

export const PATCH = guildRoute<P>('staff', async ({ req, guildId, params, session }) => {
  const { status } = z.object({ status: z.enum(['PUBLISHED', 'REMOVED']) }).parse(await req.json());
  const vouch = await prisma.vouch.findFirst({ where: { id: params.vouchId, guildId } });
  if (!vouch) throw new ApiError(404, 'Vouch not found');
  if (vouch.status === status) return { ok: true };

  if (status === 'REMOVED' && vouch.messageId) {
    const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
    if (settings?.vouchChannelId) await deleteMessage(settings.vouchChannelId, vouch.messageId).catch(() => null);
  }
  await prisma.vouch.update({ where: { id: vouch.id }, data: { status, moderatedById: session.userId, moderatedAt: new Date() } });
  await logActivity(guildId, status === 'REMOVED' ? 'VOUCH_REMOVED' : 'VOUCH_RESTORED', session.userId, {
    ticketId: vouch.ticketId,
    targetId: vouch.helperId,
    data: { source: 'dashboard' },
  });
  return { ok: true };
});
