import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  access_denied: 'Login was cancelled.',
  invalid_state: 'Login expired. Please try again.',
  token_exchange_failed: 'Discord rejected the login. Check the redirect URI in the Developer Portal.',
  not_configured: 'The dashboard is missing Discord OAuth settings.',
  discord_unavailable: 'Discord is unavailable right now.',
  login_failed: 'Login failed. Please try again.',
};

export default async function Home({ searchParams }: { searchParams: { error?: string } }) {
  if (await getSession()) redirect('/dashboard');
  const error = searchParams.error ? ERRORS[searchParams.error] ?? 'Login failed.' : null;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/20 text-3xl shadow-glow">🌙</div>
        <h1 className="text-3xl font-semibold text-white">Midnight</h1>
        <p className="mt-2 text-sm text-slate-400">Carry services dashboard. Sign in with Discord to manage tickets, vouches and staff.</p>
        {error && <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}
        <a href="/api/auth/login" className="btn-primary mt-6 w-full">Login with Discord</a>
        <p className="mt-4 text-xs text-slate-500">We only read your Discord username, avatar and server list.</p>
      </div>
    </main>
  );
}
