import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { fmtDate } from '@/lib/format';
import { helperTable } from '@/lib/stats';
import { Empty, PageHeader, StatCard, User } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function Overview({ params }: { params: { guildId: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'staff');
  const since = new Date(Date.now() - 14 * 24 * 3600 * 1000);
  const [total, open, closed, finished, vouchAgg, recentTickets, recentLogs, helpers] = await Promise.all([
    prisma.ticket.count({ where: { guildId: g } }),
    prisma.ticket.count({ where: { guildId: g, status: 'OPEN' } }),
    prisma.ticket.count({ where: { guildId: g, status: 'CLOSED' } }),
    prisma.ticket.count({ where: { guildId: g, status: 'FINISHED' } }),
    prisma.vouch.aggregate({ where: { guildId: g, status: 'PUBLISHED' }, _count: true, _avg: { rating: true } }),
    prisma.ticket.findMany({ where: { guildId: g, createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.activityLog.findMany({ where: { guildId: g }, orderBy: { createdAt: 'desc' }, take: 8 }),
    helperTable(g),
  ]);

  const days: { label: string; n: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 3600 * 1000);
    const key = d.toISOString().slice(0, 10);
    days.push({ label: key.slice(5), n: recentTickets.filter((t) => t.createdAt.toISOString().slice(0, 10) === key).length });
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  const top = helpers.slice(0, 5);
  const users = await resolveUsers([...top.map((h) => h.id), ...recentLogs.flatMap((l) => [l.actorId, l.targetId])]);

  return (
    <>
      <PageHeader title="Overview" subtitle="Live numbers straight from the Midnight database." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total tickets" value={total} />
        <StatCard label="Open" value={open} />
        <StatCard label="Closed" value={closed} hint={`${finished} finished`} />
        <StatCard label="Vouches" value={vouchAgg._count} />
        <StatCard label="Avg rating" value={vouchAgg._count ? vouchAgg._avg.rating!.toFixed(2) : '—'} hint="out of 5" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-4 font-medium text-white">Tickets opened (last 14 days)</h2>
          <div className="flex h-40 items-end gap-1.5">
            {days.map((d) => (
              <div key={d.label} className="group flex flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-slate-500 opacity-0 transition group-hover:opacity-100">{d.n}</span>
                <div className="w-full rounded-t-md bg-gradient-to-t from-brand-dim to-brand transition-all group-hover:shadow-glow" style={{ height: `${Math.max(4, (d.n / max) * 100)}%` }} />
                <span className="text-[9px] text-slate-500">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2 className="mb-4 font-medium text-white">Top helpers</h2>
          {top.length === 0 ? (
            <Empty>No helper activity yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {top.map((h) => (
                <li key={h.id} className="flex items-center justify-between text-sm">
                  <User u={users[h.id]} id={h.id} />
                  <span className="text-slate-400">{h.vouches} vouches • {h.finished} done</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-6">
        <h2 className="mb-4 font-medium text-white">Recent activity</h2>
        {recentLogs.length === 0 ? (
          <Empty>Nothing has happened yet.</Empty>
        ) : (
          <ul className="divide-y divide-midnight-line">
            {recentLogs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="flex items-center gap-2">
                  <span className="badge border-brand/30 bg-brand/10 text-brand-soft">{l.type}</span>
                  <User u={l.actorId ? users[l.actorId] : undefined} id={l.actorId} />
                </span>
                <span className="text-xs text-slate-500">{fmtDate(l.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
