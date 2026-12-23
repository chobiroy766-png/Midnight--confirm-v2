import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { logger } from './logger';

export async function logActivity(
  guildId: string,
  type: string,
  actorId?: string | null,
  extra: { targetId?: string | null; ticketId?: string | null; data?: Prisma.InputJsonValue } = {},
) {
  try {
    await prisma.activityLog.create({
      data: { guildId, type, actorId: actorId ?? null, targetId: extra.targetId ?? null, ticketId: extra.ticketId ?? null, data: extra.data },
    });
  } catch (err) {
    logger.error({ err, type }, 'Failed to write activity log');
  }
}
