import type { Prisma } from '@prisma/client';
import Link from 'next/link';
import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { fmtDate, toInt } from '@/lib/format';
import { Empty, PageHeader, Pager, User } from '@/components/ui';

export const dynamic = 'force-dynamic';
const size = 30;

export default async function Logs({ params, searchParams }: { params: { guildId: string }; searchParams: { type?: string; page?: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'admin');
  const page = toInt(searchParams.page);
  const type = /^[A-Z_]{3,40}$/.test(searchParams.type ?? '') ? searchParams.type : undefined;
  const where: Prisma.ActivityLogWhereInput = { guildId: g, ...(type ? { type } : {}) };
  const [total, logs, types] = await Promise.all([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * size, take: size }),
    prisma.activityLog.groupBy({ by: ['type'], where: { guildId: g }, _count: { _all: true } }),
  ]);
  const ticketIds = Array.from(new Set(logs.map((l) => l.ticketId).filter((x): x is string => !!x)));
  const tickets = ticketIds.length ? await prisma.ticket.findMany({ where: { id: { in: ticketIds } }, select: { id: true, number: true } }) : [];
  const num = new Map(tickets.map((t) => [t.id, t.number]));
  const users = await resolveUsers(logs.flatMap((l) => [l.actorId, l.targetId]));

  return (
    <>
      <PageHeader title="Activity logs" subtitle="Ticket actions, staff actions, vouch moderation and configuration changes." />
      <form className="card mb-4 flex flex-wrap gap-3" method="get">
        <select name="type" defaultValue={type ?? ''} className="input max-w-xs">
          <option value="">All events</option>
          {types.sort((a, b) => a.type.localeCompare(b.type)).map((t) => <option key={t.type} value={t.type}>{t.type} ({t._count._all})</option>)}
        </select>
        <button className="btn-primary">Filter</button>
        {type && <Link href={`/dashboard/${g}/logs`} className="btn-ghost">Clear</Link>}
      </form>
      {logs.length === 0 ? (
        <Empty>No activity recorded.</Empty>
      ) : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full">
            <thead className="border-b border-midnight-line"><tr><th className="th">When</th><th className="th">Event</th><th className="th">Actor</th><th className="th">Target</th><th className="th">Ticket</th></tr></thead>
            <tbody className="divide-y divide-midnight-line">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="td whitespace-nowrap text-xs text-slate-400">{fmtDate(l.createdAt)}</td>
                  <td className="td"><span className="badge border-brand/30 bg-brand/10 text-brand-soft">{l.type}</span></td>
                  <td className="td"><User u={l.actorId ? users[l.actorId] : undefined} id={l.actorId} /></td>
                  <td className="td"><User u={l.targetId ? users[l.targetId] : undefined} id={l.targetId} /></td>
                  <td className="td text-slate-300">{l.ticketId && num.has(l.ticketId) ? <Link className="text-brand-soft hover:underline" href={`/dashboard/${g}/tickets/${l.ticketId}`}>#{num.get(l.ticketId)}</Link> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager base={`/dashboard/${g}/logs${type ? `?type=${type}` : ''}`} page={page} total={total} size={size} />
    </>
  );
}
