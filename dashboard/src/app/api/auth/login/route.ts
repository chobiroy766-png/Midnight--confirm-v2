import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function baseUrl() {
  return (process.env.DASHBOARD_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}

export async function GET() {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: 'DISCORD_CLIENT_ID is not configured' }, { status: 500 });
  const state = randomBytes(16).toString('hex');
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', `${baseUrl()}/api/auth/callback`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'identify guilds');
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'none');
  const res = NextResponse.redirect(url.toString());
  res.cookies.set('midnight_oauth_state', state, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 600 });
  return res;
}
