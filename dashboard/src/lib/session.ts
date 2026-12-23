import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';

export interface SessionGuild { id: string; name: string; icon: string | null; owner: boolean; permissions: string }
export interface Session { userId: string; username: string; avatar: string | null; guilds: SessionGuild[] }

export const SESSION_COOKIE = 'midnight_session';
const TTL_MS = 7 * 24 * 3600 * 1000;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

export async function createSession(user: { id: string; username: string; avatar: string | null }, guilds: SessionGuild[]) {
  const token = randomBytes(32).toString('hex');
  await prisma.dashboardSession.create({
    data: {
      id: hash(token),
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      guilds: guilds as unknown as Prisma.InputJsonValue,
      expiresAt: new Date(Date.now() + TTL_MS),
    },
  });
  await prisma.dashboardSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => null);
  return token;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: TTL_MS / 1000,
};

export async function getSession(): Promise<Session | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await prisma.dashboardSession.findUnique({ where: { id: hash(token) } });
  if (!row || row.expiresAt < new Date()) return null;
  return { userId: row.userId, username: row.username, avatar: row.avatar, guilds: row.guilds as unknown as SessionGuild[] };
}

export async function destroySession() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) await prisma.dashboardSession.deleteMany({ where: { id: hash(token) } });
}
