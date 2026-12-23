import { guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { invalidate } from '@/lib/discord';
import { assertGuildRefs, settingsSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';
type P = { guildId: string };

export const PUT = guildRoute<P>('admin', async ({ req, guildId, session }) => {
  const data = settingsSchema.parse(await req.json());
  if (Object.keys(data).length === 0) return { ok: true };
  await assertGuildRefs(guildId, {
    roles: [...(data.staffRoleIds ?? []), ...(data.adminRoleIds ?? [])],
    categories: [data.ticketCategoryId, data.closedCategoryId],
    textChannels: [data.logChannelId, data.transcriptChannelId, data.vouchChannelId],
  });
  await prisma.guildSettings.upsert({
    where: { guildId },
    update: data,
    create: { guildId, ...data },
  });
  invalidate(`level:${guildId}:`);
  await logActivity(guildId, 'SETTINGS_CHANGED', session.userId, { data: { source: 'dashboard', changed: Object.keys(data) } });
  return { ok: true };
});
