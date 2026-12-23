import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { loadMeta } from '@/lib/guild-meta';
import { loadSettings } from '@/lib/settings-data';
import { helperTable } from '@/lib/stats';
import { Empty, PageHeader, User } from '@/components/ui';
import { SettingsForm } from '@/components/SettingsForm';
import { AddStaff, StaffRowEditor } from '@/components/StaffEditor';

export const dynamic = 'force-dynamic';

export default async function Staff({ params }: { params: { guildId: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'admin');
  const [settings, meta, helpers, configs] = await Promise.all([
    loadSettings(g),
    loadMeta(g),
    helperTable(g),
    prisma.staffConfig.findMany({ where: { guildId: g } }),
  ]);
  const cfg = new Map(configs.map((c) => [c.userId, c]));
  const stats = new Map(helpers.map((h) => [h.id, h]));
  const ids = Array.from(new Set([...helpers.map((h) => h.id), ...configs.map((c) => c.userId)]));
  const users = await resolveUsers(ids);
  const rows = ids
    .map((id) => ({ id, s: stats.get(id) ?? { id, claimed: 0, finished: 0, vouches: 0, avg: 0 }, c: cfg.get(id) }))
    .sort((a, b) => b.s.finished - a.s.finished || b.s.vouches - a.s.vouches);

  return (
    <>
      <PageHeader title="Staff management" subtitle="Control who counts as staff or admin, and track each helper's handled tickets and vouches." />
      {meta.error && <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">Could not load roles from Discord.</div>}
      <SettingsForm guildId={g} variant="roles" initial={settings} roles={meta.roles} textChannels={meta.textChannels} categories={meta.categories} />

      <h2 className="mb-3 mt-8 text-lg font-semibold text-white">Helpers</h2>
      {rows.length === 0 ? (
        <Empty>No helper activity yet. Helpers appear here once they claim a ticket.</Empty>
      ) : (
        <div className="space-y-3">
          {rows.map(({ id, s, c }) => (
            <div key={id} className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-base"><User u={users[id]} id={id} />{c?.displayName && <span className="ml-2 text-xs text-slate-500">({c.displayName})</span>}</span>
                <div className="flex gap-5 text-center text-xs text-slate-400">
                  <div><div className="text-lg font-semibold text-white">{s.claimed}</div>handled</div>
                  <div><div className="text-lg font-semibold text-white">{s.finished}</div>finished</div>
                  <div><div className="text-lg font-semibold text-white">{s.vouches}</div>vouches</div>
                  <div><div className="text-lg font-semibold text-brand-soft">{s.vouches ? s.avg.toFixed(2) : '—'}</div>avg ★</div>
                </div>
              </div>
              <StaffRowEditor guildId={g} userId={id} displayName={c?.displayName ?? ''} notes={c?.notes ?? ''} saved={!!c} />
            </div>
          ))}
        </div>
      )}
      <div className="mt-4"><AddStaff guildId={g} /></div>
    </>
  );
}
