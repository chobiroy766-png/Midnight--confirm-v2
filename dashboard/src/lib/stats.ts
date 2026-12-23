import { prisma } from './db';

export interface HelperRow { id: string; claimed: number; finished: number; vouches: number; avg: number }

/** Per-helper stats combined from tickets and published vouches. */
export async function helperTable(guildId: string): Promise<HelperRow[]> {
  const [claimed, finished, vouches] = await Promise.all([
    prisma.ticket.groupBy({ by: ['claimedById'], where: { guildId, claimedById: { not: null } }, _count: { _all: true } }),
    prisma.ticket.groupBy({ by: ['claimedById'], where: { guildId, claimedById: { not: null }, status: 'FINISHED' }, _count: { _all: true } }),
    prisma.vouch.groupBy({ by: ['helperId'], where: { guildId, status: 'PUBLISHED' }, _count: { _all: true }, _avg: { rating: true } }),
  ]);
  const map = new Map<string, HelperRow>();
  const row = (id: string) => {
    let r = map.get(id);
    if (!r) map.set(id, (r = { id, claimed: 0, finished: 0, vouches: 0, avg: 0 }));
    return r;
  };
  for (const c of claimed) if (c.claimedById) row(c.claimedById).claimed = c._count._all;
  for (const f of finished) if (f.claimedById) row(f.claimedById).finished = f._count._all;
  for (const v of vouches) {
    const r = row(v.helperId);
    r.vouches = v._count._all;
    r.avg = v._avg.rating ?? 0;
  }
  return Array.from(map.values()).sort((a, b) => b.vouches - a.vouches || b.finished - a.finished);
}
