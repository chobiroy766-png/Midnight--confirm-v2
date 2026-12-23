import Link from 'next/link';
import type { Prisma, TicketStatus } from '@prisma/client';
import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { fmtDate, pageSize, toInt } from '@/lib/format';
import { Badge, Empty, PageHeader, Pager, User } from '@/components/ui';

export const dynamic = 'force-dynamic';
const STATUSES = ['OPEN', 'CLOSED', 'FINISHED'];

export default async function Tickets({ params, searchParams }: { params: { guildId: string }; searchParams: { status?: string; q?: string; page?: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'staff');
  const status = STATUSES.includes(searchParams.status ?? '') ? (searchParams.status as TicketStatus) : undefined;
  const q = (searchParams.q ?? '').trim().slice(0, 60);
  const page = toInt(searchParams.page);

  const where: Prisma.TicketWhereInput = { guildId: g, ...(status ? { status } : {}) };
  if (/^\d{1,7}$/.test(q)) where.number = parseInt(q, 10);
  else if (/^\d{15,25}$/.test(q)) where.OR = [{ openerId: q }, { claimedById: q }];
  else if (q) where.category = { label: { contains: q, mode: 'insensitive' } };

  const [total, tickets] = await Promise.all([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      orderBy: { number: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { category: { select: { label: true } }, vouch: { select: { rating: true, status: true } }, transcript: { select: { id: true } } },
    }),
  ]);
  const users = await resolveUsers(tickets.flatMap((t) => [t.openerId, t.claimedById]));
  const base = `/dashboard/${g}/tickets?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) }).toString()}`;

  return (
    <>
      <PageHeader title="Tickets" subtitle="Search by ticket number, user ID, or category name." />
      <form className="card mb-4 flex flex-wrap gap-3" method="get">
        <input name="q" defaultValue={q} placeholder="Ticket #, user ID or category…" className="input max-w-xs" />
        <select name="status" defaultValue={status ?? ''} className="input max-w-[11rem]">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button className="btn-primary">Filter</button>
        {(q || status) && <Link href={`/dashboard/${g}/tickets`} className="btn-ghost">Clear</Link>}
      </form>

      {tickets.length === 0 ? (
        <Empty>No tickets match your filters.</Empty>
      ) : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full">
            <thead className="border-b border-midnight-line">
              <tr><th className="th">#</th><th className="th">Category</th><th className="th">Customer</th><th className="th">Helper</th><th className="th">Status</th><th className="th">Opened</th><th className="th"></th></tr>
            </thead>
            <tbody className="divide-y divide-midnight-line">
              {tickets.map((t) => (
                <tr key={t.id} className="transition hover:bg-white/[0.03]">
                  <td className="td font-medium text-white">#{t.number}</td>
                  <td className="td text-slate-300">{t.category?.label ?? '—'}</td>
                  <td className="td"><User u={users[t.openerId]} id={t.openerId} /></td>
                  <td className="td"><User u={t.claimedById ? users[t.claimedById] : undefined} id={t.claimedById} /></td>
                  <td className="td"><Badge kind={t.status}>{t.status}</Badge></td>
                  <td className="td text-xs text-slate-400">{fmtDate(t.createdAt)}</td>
                  <td className="td text-right"><Link href={`/dashboard/${g}/tickets/${t.id}`} className="btn-ghost !py-1">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager base={base} page={page} total={total} size={pageSize} />
    </>
  );
}
