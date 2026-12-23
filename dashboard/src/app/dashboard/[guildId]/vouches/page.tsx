import Link from 'next/link';
import type { Prisma, VouchStatus } from '@prisma/client';
import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { fmtDate, pageSize, stars, toInt } from '@/lib/format';
import { Badge, Empty, PageHeader, Pager, StatCard, User } from '@/components/ui';
import { VouchActions } from '@/components/VouchActions';

export const dynamic = 'force-dynamic';

export default async function Vouches({ params, searchParams }: { params: { guildId: string }; searchParams: { status?: string; rating?: string; helper?: string; q?: string; page?: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'staff');
  const status = ['PUBLISHED', 'REMOVED'].includes(searchParams.status ?? '') ? (searchParams.status as VouchStatus) : undefined;
  const rating = ['1', '2', '3', '4', '5'].includes(searchParams.rating ?? '') ? parseInt(searchParams.rating!, 10) : undefined;
  const helper = /^\d{15,25}$/.test(searchParams.helper ?? '') ? searchParams.helper : undefined;
  const q = (searchParams.q ?? '').trim().slice(0, 60);
  const page = toInt(searchParams.page);

  const where: Prisma.VouchWhereInput = { guildId: g, ...(status ? { status } : {}), ...(rating ? { rating } : {}), ...(helper ? { helperId: helper } : {}), ...(q ? { review: { contains: q, mode: 'insensitive' } } : {}) };
  const [total, vouches, ranking, helperAgg] = await Promise.all([
    prisma.vouch.count({ where }),
    prisma.vouch.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { ticket: { select: { number: true } } } }),
    prisma.vouch.groupBy({ by: ['helperId'], where: { guildId: g, status: 'PUBLISHED' }, _count: { _all: true }, _avg: { rating: true } }),
    helper ? prisma.vouch.aggregate({ where: { guildId: g, helperId: helper, status: 'PUBLISHED' }, _count: true, _avg: { rating: true } }) : null,
  ]);
  const ranked = [...ranking].sort((a, b) => b._count._all - a._count._all || (b._avg.rating ?? 0) - (a._avg.rating ?? 0)).slice(0, 10);
  const users = await resolveUsers([...ranked.map((r) => r.helperId), ...vouches.flatMap((v) => [v.customerId, v.helperId]), helper]);
  const qs = new URLSearchParams({ ...(status ? { status } : {}), ...(rating ? { rating: String(rating) } : {}), ...(helper ? { helper } : {}), ...(q ? { q } : {}) }).toString();

  return (
    <>
      <PageHeader title="Vouches" subtitle="Moderate reviews and see how each helper is doing." />

      {helper && helperAgg && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <div className="card flex items-center justify-between sm:col-span-1"><User u={users[helper]} id={helper} /><Link href={`/dashboard/${g}/vouches`} className="btn-ghost !py-1">Clear</Link></div>
          <StatCard label="Vouches" value={helperAgg._count} />
          <StatCard label="Average rating" value={helperAgg._count ? helperAgg._avg.rating!.toFixed(2) : '—'} />
        </div>
      )}

      <div className="card mb-4">
        <h2 className="mb-3 font-medium text-white">Helper rankings</h2>
        {ranked.length === 0 ? (
          <Empty>No published vouches yet.</Empty>
        ) : (
          <ol className="grid gap-2 sm:grid-cols-2">
            {ranked.map((r, i) => (
              <li key={r.helperId}>
                <Link href={`/dashboard/${g}/vouches?helper=${r.helperId}`} className="flex items-center justify-between rounded-xl border border-midnight-line px-3 py-2 text-sm transition hover:border-brand/60">
                  <span className="flex items-center gap-3"><span className="w-5 text-slate-500">{i + 1}</span><User u={users[r.helperId]} id={r.helperId} /></span>
                  <span className="text-slate-400">{r._count._all} • <span className="text-brand-soft">{(r._avg.rating ?? 0).toFixed(2)}★</span></span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>

      <form className="card mb-4 flex flex-wrap gap-3" method="get">
        {helper && <input type="hidden" name="helper" value={helper} />}
        <input name="q" defaultValue={q} placeholder="Search review text…" className="input max-w-xs" />
        <select name="rating" defaultValue={rating ?? ''} className="input max-w-[9rem]">
          <option value="">Any rating</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
        </select>
        <select name="status" defaultValue={status ?? ''} className="input max-w-[10rem]">
          <option value="">All statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="REMOVED">Removed</option>
        </select>
        <button className="btn-primary">Filter</button>
      </form>

      {vouches.length === 0 ? (
        <Empty>No vouches match your filters.</Empty>
      ) : (
        <div className="space-y-3">
          {vouches.map((v) => (
            <div key={v.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-brand-soft">{stars(v.rating)}</span>
                    <Badge kind={v.status}>{v.status}</Badge>
                    <span className="text-slate-500">Ticket #{v.ticket.number} • {fmtDate(v.createdAt)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-slate-200">{v.review}</p>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                    <span className="flex items-center gap-2">Customer <User u={users[v.customerId]} id={v.customerId} /></span>
                    <span className="flex items-center gap-2">Helper <User u={users[v.helperId]} id={v.helperId} /></span>
                  </div>
                </div>
                <VouchActions guildId={g} vouchId={v.id} status={v.status} />
              </div>
            </div>
          ))}
        </div>
      )}
      <Pager base={`/dashboard/${g}/vouches${qs ? `?${qs}` : ''}`} page={page} total={total} size={pageSize} />
    </>
  );
}
