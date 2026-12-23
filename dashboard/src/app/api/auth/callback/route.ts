import { NextRequest, NextResponse } from 'next/server';
import { createSession, SESSION_COOKIE, sessionCookieOptions, type SessionGuild } from '@/lib/session';

export const dynamic = 'force-dynamic';
const base = () => (process.env.DASHBOARD_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const fail = (reason: string) => NextResponse.redirect(`${base()}/?error=${encodeURIComponent(reason)}`);

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const saved = req.cookies.get('midnight_oauth_state')?.value;
  if (req.nextUrl.searchParams.get('error')) return fail('access_denied');
  if (!code || !state || !saved || state !== saved) return fail('invalid_state');

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail('not_configured');

  try {
    const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${base()}/api/auth/callback`,
      }),
    });
    if (!tokenRes.ok) return fail('token_exchange_failed');
    const { access_token } = (await tokenRes.json()) as { access_token: string };
    const headers = { Authorization: `Bearer ${access_token}` };

    const [meRes, guildsRes] = await Promise.all([
      fetch('https://discord.com/api/v10/users/@me', { headers }),
      fetch('https://discord.com/api/v10/users/@me/guilds', { headers }),
    ]);
    if (!meRes.ok || !guildsRes.ok) return fail('discord_unavailable');
    const me = (await meRes.json()) as { id: string; username: string; global_name?: string | null; avatar: string | null };
    const rawGuilds = (await guildsRes.json()) as { id: string; name: string; icon: string | null; owner: boolean; permissions: string }[];
    const guilds: SessionGuild[] = rawGuilds.map((g) => ({ id: g.id, name: g.name, icon: g.icon, owner: g.owner, permissions: g.permissions }));

    // We only needed the token to read identity + guild list; revoke it right away.
    await fetch('https://discord.com/api/v10/oauth2/token/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, token: access_token }),
    }).catch(() => null);

    const token = await createSession({ id: me.id, username: me.global_name || me.username, avatar: me.avatar }, guilds);
    const res = NextResponse.redirect(`${base()}/dashboard`);
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
    res.cookies.delete('midnight_oauth_state');
    return res;
  } catch (err) {
    console.error('OAuth callback failed', err);
    return fail('login_failed');
  }
}
