import { ApiError, guildRoute } from '@/lib/api';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
type P = { guildId: string; ticketId: string };

export const GET = guildRoute<P>('staff', async ({ req, guildId, params }) => {
  const t = await prisma.transcript.findFirst({
    where: { ticketId: params.ticketId, ticket: { guildId } },
    include: { ticket: { select: { number: true } } },
  });
  if (!t) throw new ApiError(404, 'No transcript for this ticket');
  const download = req.nextUrl.searchParams.get('download') === '1';
  return new Response(t.html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Transcripts contain user-generated content: sandbox it fully (no scripts, no network except images).
      'Content-Security-Policy': "sandbox; default-src 'none'; img-src https:; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
      ...(download ? { 'Content-Disposition': `attachment; filename="transcript-${t.ticket.number}.html"` } : {}),
    },
  });
});
