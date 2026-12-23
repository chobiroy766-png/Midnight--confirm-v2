import Link from 'next/link';
import { redirect } from 'next/navigation';
import { computeLevel } from '@/lib/access';
import { prisma } from '@/lib/db';
import { guildIconUrl, userAvatarUrl } from '@/lib/discord';
import { getSession } from '@/lib/session';
import { Badge } from '@/components/ui';

export const dynamic = 'force-dynamic';

const PERMS = BigInt(125968); // View, Send, Embed, Attach, History, Manage Channels, Manage Messages
const canInvite = (perm: string, owner: boolean) => {
  if (owner) return true;
  const p = BigInt(perm);
  return (p & BigInt(0x20)) !== BigInt(0) || (p & BigInt(0x8)) !== BigInt(0);
};

export default async function ServerSelect({ searchParams }: { searchParams: { denied?: string } }) {
  const session = await getSession();
  if (!session) redirect('/');
  const inDb = new Set((await prisma.guild.findMany({ where: { id: { in: session.guilds.map((g) => g.id) } }, select: { id: true } })).map((g) => g.id));
  const entries = await Promise.all(
    session.guilds.map(async (g) => ({ g, level: inDb.has(g.id) ? await computeLevel(g.id, session.userId) : ('none' as const), botIn: inDb.has(g.id) })),
  );
  const open = entries.filter((e) => e.level !== 'none');
  const invite = entries.filter((e) => !e.botIn && canInvite(e.g.permissions, e.g.owner));
  const clientId = process.env.DISCORD_CLIENT_ID ?? '';

  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/20 text-xl shadow-glow">🌙</div>
          <span className="text-lg font-semibold text-white">Midnight</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={userAvatarUrl(session.userId, session.avatar)} alt="" className="h-8 w-8 rounded-full" />
          <span className="text-slate-300">{session.username}</span>
          <form action="/api/auth/logout" method="post"><button className="btn-ghost">Log out</button></form>
        </div>
      </header>

      {searchParams.denied && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">You do not have permission to open that page.</div>
      )}
      <h1 className="mb-1 text-2xl font-semibold text-white">Select a server</h1>
      <p className="mb-6 text-sm text-slate-400">Only servers where Midnight is installed and you are staff or an admin are shown.</p>

      {open.length === 0 ? (
        <div className="card text-sm text-slate-400">You don&apos;t have dashboard access in any server yet. Ask an admin to give you a staff role (<code>/setup role</code>).</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {open.map(({ g, level }) => (
            <Link key={g.id} href={`/dashboard/${g.id}`} className="card flex items-center gap-4 transition hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-glow">
              {guildIconUrl(g.id, g.icon) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={guildIconUrl(g.id, g.icon)!} alt="" className="h-12 w-12 rounded-xl" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/20 text-lg font-semibold">{g.name[0]}</div>
              )}
              <div className="min-w-0">
                <div className="truncate font-medium text-white">{g.name}</div>
                <Badge kind={level}>{level === 'admin' ? 'Admin' : 'Staff'}</Badge>
              </div>
            </Link>
          ))}
        </div>
      )}

      {invite.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-semibold text-white">Add Midnight to a server</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {invite.map(({ g }) => (
              <a
                key={g.id}
                className="card flex items-center justify-between transition hover:border-brand/60"
                href={`https://discord.com/oauth2/authorize?client_id=${clientId}&scope=bot%20applications.commands&permissions=${PERMS.toString()}&guild_id=${g.id}&disable_guild_select=true`}
              >
                <span className="truncate">{g.name}</span>
                <span className="btn-ghost">Invite bot</span>
              </a>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
