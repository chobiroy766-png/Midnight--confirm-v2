import { ApiError, guildRoute, logActivity } from '@/lib/api';
import { prisma } from '@/lib/db';
import { assertGuildRefs, panelSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';
type P = { guildId: string; panelId: string };

export const PUT = guildRoute<P>('admin', async ({ req, guildId, params, session }) => {
  const d = panelSchema.parse(await req.json());
  const existing = await prisma.panel.findFirst({ where: { id: params.panelId, guildId }, include: { categories: true } });
  if (!existing) throw new ApiError(404, 'Panel not found');
  const labels = d.categories.map((c) => c.label.toLowerCase());
  if (new Set(labels).size !== labels.length) throw new ApiError(400, 'Category labels must be unique');
  for (const c of d.categories) {
    if (c.id && !existing.categories.some((e) => e.id === c.id)) throw new ApiError(400, 'Unknown category in request');
  }
  await assertGuildRefs(guildId, {
    roles: d.categories.flatMap((c) => c.staffRoleIds),
    categories: d.categories.map((c) => c.discordCategoryId),
  });

  await prisma.$transaction(async (tx) => {
    await tx.panel.update({
      where: { id: existing.id },
      data: { name: d.name, title: d.title, description: d.description, footer: d.footer ?? null, color: d.color ?? null },
    });
    const keep = d.categories.filter((c) => c.id).map((c) => c.id as string);
    // Free the unique (panelId,label) slots first so renames/swaps cannot collide.
    await tx.panelCategory.deleteMany({ where: { panelId: existing.id, id: { notIn: keep } } });
    const dataFor = (c: (typeof d.categories)[number], i: number) => ({
      label: c.label,
      emoji: c.emoji ?? null,
      description: c.description ?? null,
      style: c.style,
      staffRoleIds: c.staffRoleIds,
      discordCategoryId: c.discordCategoryId ?? null,
      formQuestion: c.formQuestion ?? null,
      position: i,
    });
    // Pass 1: park kept categories under temporary unique labels so renames/swaps cannot collide.
    for (const [i, c] of d.categories.entries()) {
      if (c.id) await tx.panelCategory.update({ where: { id: c.id }, data: { ...dataFor(c, i), label: `tmp-${i}-${c.id}` } });
    }
    // Pass 2: create new categories.
    for (const [i, c] of d.categories.entries()) {
      if (!c.id) await tx.panelCategory.create({ data: { ...dataFor(c, i), panelId: existing.id } });
    }
    // Pass 3: restore the real labels.
    for (const c of d.categories) if (c.id) await tx.panelCategory.update({ where: { id: c.id }, data: { label: c.label } });
  });
  await logActivity(guildId, 'PANEL_UPDATED', session.userId, { data: { source: 'dashboard', name: d.name } });
  return { ok: true };
});

export const DELETE = guildRoute<P>('admin', async ({ guildId, params, session }) => {
  const panel = await prisma.panel.findFirst({ where: { id: params.panelId, guildId } });
  if (!panel) throw new ApiError(404, 'Panel not found');
  await prisma.panel.delete({ where: { id: panel.id } });
  await logActivity(guildId, 'PANEL_DELETED', session.userId, { data: { source: 'dashboard', name: panel.name } });
  return { ok: true };
});
