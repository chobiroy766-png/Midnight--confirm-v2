import Link from 'next/link';
import { notFound } from 'next/navigation';
import { pageAccess } from '@/lib/access';
import { prisma } from '@/lib/db';
import { resolveUsers } from '@/lib/discord';
import { fmtDate, stars } from '@/lib/format';
import { Badge, PageHeader, User } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function TicketDetail({ params }: { params: { guildId: string; ticketId: string } }) {
  const g = params.guildId;
  await pageAccess(g, 'staff');
  const t = await prisma.ticket.findFirst({
    where: { id: params.ticketId, guildId: g },
    include: { category: true, assignments: { orderBy: { assignedAt: 'asc' } }, vouch: true, transcript: { select: { messageCount: true } } },
  });
  if (!t) notFound();
  const users = await resolveUsers([t.openerId, t.claimedById, t.closedById, ...t.assignments.map((a) => a.staffId)]);
  const tUrl = `/api/guilds/${g}/tickets/${t.id}/transcript`;

  return (
    <>
      <PageHeader
        title={`Ticket #${t.number}`}
        subtitle={t.category?.label ?? 'No category'}
        actions={<Link href={`/dashboard/${g}/tickets`} className="btn-ghost">← Back</Link>}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-3 text-sm lg:col-span-1">
          <div className="flex items-center justify-between"><span className="text-slate-400">Status</span><Badge kind={t.status}>{t.status}</Badge></div>
          <div className="flex items-center justify-between"><span className="text-slate-400">Customer</span><User u={users[t.openerId]} id={t.openerId} /></div>
          <div className="flex items-center justify-between"><span className="text-slate-400">Helper</span><User u={t.claimedById ? users[t.claimedById] : undefined} id={t.claimedById} /></div>
          <div className="flex items-center justify-between"><span className="text-slate-400">Opened</span><span>{fmtDate(t.createdAt)}</span></div>
          {t.closedAt && <div className="flex items-center justify-between"><span className="text-slate-400">Closed</span><span>{fmtDate(t.closedAt)}</span></div>}
          {t.closedById && <div className="flex items-center justify-between"><span className="text-slate-400">Closed by</span><User u={users[t.closedById]} id={t.closedById} /></div>}
          {t.closeReason && <div><span className="text-slate-400">Reason</span><p className="mt-1 text-slate-200">{t.closeReason}</p></div>}
          {t.details && <div><span className="text-slate-400">{t.category?.formQuestion ?? 'Details'}</span><p className="mt-1 whitespace-pre-wrap text-slate-200">{t.details}</p></div>}
          {t.vouch && (
            <div className="rounded-xl border border-midnight-line p-3">
              <div className="text-brand-soft">{stars(t.vouch.rating)} <Badge kind={t.vouch.status}>{t.vouch.status}</Badge></div>
              <p className="mt-1 text-slate-300">{t.vouch.review}</p>
            </div>
          )}
          {t.assignments.length > 0 && (
            <div>
              <div className="mb-1 text-slate-400">Assignment history</div>
              <ul className="space-y-1">
                {t.assignments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-xs"><User u={users[a.staffId]} id={a.staffId} /><span className="text-slate-500">{fmtDate(a.assignedAt)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-medium text-white">Transcript {t.transcript && <span className="text-xs text-slate-500">({t.transcript.messageCount} messages)</span>}</h2>
            {t.transcript && (
              <div className="flex gap-2">
                <a href={tUrl} target="_blank" rel="noreferrer" className="btn-ghost !py-1">Open</a>
                <a href={`${tUrl}?download=1`} className="btn-ghost !py-1">Download</a>
              </div>
            )}
          </div>
          {t.transcript ? (
            <iframe src={tUrl} sandbox="" title="Transcript" className="h-[32rem] w-full rounded-xl border border-midnight-line bg-midnight-bg" />
          ) : (
            <div className="rounded-xl border border-dashed border-midnight-line p-8 text-center text-sm text-slate-400">
              {t.status === 'OPEN' ? 'A transcript is generated when the ticket is closed or finished.' : 'No transcript was saved for this ticket.'}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
