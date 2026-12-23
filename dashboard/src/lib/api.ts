import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { computeLevel, type Level } from './access';
import { prisma } from './db';
import { DiscordError } from './discord';
import { getSession, type Session } from './session';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin || !host) throw new ApiError(403, 'Missing origin');
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, 'Bad origin');
  }
  if (originHost !== host) throw new ApiError(403, 'Cross-site request blocked');
}

export function toResponse(e: unknown): NextResponse {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    const i = e.issues[0];
    return NextResponse.json({ error: `${i.path.join('.') || 'input'}: ${i.message}` }, { status: 400 });
  }
  if (e instanceof DiscordError) {
    const msg =
      e.status === 403 ? 'Discord refused the request. Make sure the bot can access that channel or role.'
      : e.status === 404 ? 'Discord could not find that channel or message.'
      : `Discord error (${e.status}).`;
    return NextResponse.json({ error: msg }, { status: 502 });
  }
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P2002') return NextResponse.json({ error: 'That name already exists.' }, { status: 409 });
  if (code === 'P2025') return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  console.error('API error', e);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}

export interface GuildCtx<P> {
  req: NextRequest;
  params: P;
  session: Session;
  level: Level;
  guildId: string;
}

/** Wraps a route handler with CSRF (origin) check, session auth, and per-guild permission check. */
export function guildRoute<P extends { guildId: string }>(min: 'staff' | 'admin', fn: (c: GuildCtx<P>) => Promise<unknown>) {
  return async (req: NextRequest, { params }: { params: P }): Promise<Response> => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') assertSameOrigin(req);
      const session = await getSession();
      if (!session) throw new ApiError(401, 'Not signed in');
      const guild = await prisma.guild.findUnique({ where: { id: params.guildId } });
      if (!guild) throw new ApiError(404, 'The bot is not in this server');
      const level = await computeLevel(params.guildId, session.userId);
      if (level === 'none' || (min === 'admin' && level !== 'admin')) throw new ApiError(403, 'You do not have permission to do that');
      const out = await fn({ req, params, session, level, guildId: params.guildId });
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return toResponse(e);
    }
  };
}

export async function logActivity(
  guildId: string,
  type: string,
  actorId: string,
  extra: { targetId?: string | null; ticketId?: string | null; data?: Record<string, unknown> } = {},
) {
  await prisma.activityLog
    .create({
      data: {
        guildId,
        type,
        actorId,
        targetId: extra.targetId ?? null,
        ticketId: extra.ticketId ?? null,
        data: (extra.data ?? { source: 'dashboard' }) as Prisma.InputJsonValue,
      },
    })
    .catch((err) => console.error('activity log failed', err));
}
