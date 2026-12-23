import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { loadMeta } from '@/lib/guild-meta';
import { PageHeader } from '@/components/ui';
import { emptyPanel, PanelEditor, type CatDraft, type PanelDraft } from '@/components/PanelEditor';

export const dynamic = 'force-dynamic';

export default async function Panels({ params }: { params: { guildId: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'admin');
  const [panels, meta] = await Promise.all([
    prisma.panel.findMany({ where: { guildId: g }, orderBy: { createdAt: 'asc' }, include: { categories: { orderBy: { position: 'asc' } } } }),
    loadMeta(g),
  ]);
  const drafts: PanelDraft[] = panels.map((p) => ({
    id: p.id,
    name: p.name,
    title: p.title,
    description: p.description,
    footer: p.footer ?? '',
    color: p.color ?? '',
    channelId: p.channelId,
    published: !!p.messageId,
    categories: p.categories.map((c): CatDraft => ({
      id: c.id,
      label: c.label,
      emoji: c.emoji ?? '',
      description: c.description ?? '',
      style: (['PRIMARY', 'SECONDARY', 'SUCCESS', 'DANGER'].includes(c.style) ? c.style : 'PRIMARY') as CatDraft['style'],
      staffRoleIds: c.staffRoleIds,
      discordCategoryId: c.discordCategoryId,
      formQuestion: c.formQuestion ?? '',
    })),
  }));

  return (
    <>
      <PageHeader title="Ticket panels" subtitle="Design the embed and buttons customers use to open tickets, then publish straight to Discord." />
      {meta.error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">Could not load channels/roles from Discord. Publishing needs the bot token and the bot in this server.</div>}
      <div className="space-y-4">
        {drafts.map((d) => (
          <PanelEditor key={d.id} guildId={g} initial={d} roles={meta.roles} textChannels={meta.textChannels} categories={meta.categories} />
        ))}
        <PanelEditor key={`new-${drafts.length}`} guildId={g} initial={emptyPanel()} roles={meta.roles} textChannels={meta.textChannels} categories={meta.categories} />
      </div>
    </>
  );
}
