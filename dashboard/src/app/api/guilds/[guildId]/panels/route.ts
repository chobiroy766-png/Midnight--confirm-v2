import { ApiError, guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { assertGuildRefs, panelSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';
type P = { guildId: string };

export const POST = guildRoute<P>('admin', async ({ req, guildId, session }) => {
  const d = panelSchema.parse(await req.json());
  const labels = d.categories.map((c) => c.label.toLowerCase());
  if (new Set(labels).size !== labels.length) throw new ApiError(400, 'Category labels must be unique');
  await assertGuildRefs(guildId, {
    roles: d.categories.flatMap((c) => c.staffRoleIds),
    categories: d.categories.map((c) => c.discordCategoryId),
  });
  const panel = await prisma.panel.create({
    data: {
      guildId,
      name: d.name,
      title: d.title,
      description: d.description,
      footer: d.footer ?? null,
      color: d.color ?? null,
      categories: {
        create: d.categories.map((c, i) => ({
          label: c.label,
          emoji: c.emoji ?? null,
          description: c.description ?? null,
          style: c.style,
          staffRoleIds: c.staffRoleIds,
          discordCategoryId: c.discordCategoryId ?? null,
          formQuestion: c.formQuestion ?? null,
          position: i,
        })),
      },
    },
  });
  await logActivity(guildId, 'PANEL_CREATED', session.userId, { data: { source: 'dashboard', name: d.name } });
  return { id: panel.id };
});
