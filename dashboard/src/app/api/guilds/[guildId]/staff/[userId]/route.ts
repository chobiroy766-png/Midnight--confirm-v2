import { z } from 'zod';
import { ApiError, guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { getMember } from '@/lib/discord';
import { snowflake } from '@/lib/validation';

export const dynamic = 'force-dynamic';
type P = { guildId: string; userId: string };

const body = z.object({
  displayName: z.string().trim().max(60).transform((v) => v || null).nullish(),
  notes: z.string().trim().max(500).transform((v) => v || null).nullish(),
});

export const PUT = guildRoute<P>('admin', async ({ req, guildId, params, session }) => {
  const userId = snowflake.parse(params.userId);
  const d = body.parse(await req.json());
  if (!(await getMember(guildId, userId))) throw new ApiError(400, 'That user is not a member of this server');
  await prisma.staffConfig.upsert({
    where: { guildId_userId: { guildId, userId } },
    update: { displayName: d.displayName ?? null, notes: d.notes ?? null },
    create: { guildId, userId, displayName: d.displayName ?? null, notes: d.notes ?? null },
  });
  await logActivity(guildId, 'STAFF_UPDATED', session.userId, { targetId: userId, data: { source: 'dashboard' } });
  return { ok: true };
});

export const DELETE = guildRoute<P>('admin', async ({ guildId, params, session }) => {
  const userId = snowflake.parse(params.userId);
  await prisma.staffConfig.deleteMany({ where: { guildId, userId } });
  await logActivity(guildId, 'STAFF_REMOVED', session.userId, { targetId: userId, data: { source: 'dashboard' } });
  return { ok: true };
});
