import Link from 'next/link';
import type { ReactNode } from 'react';
import { pageAccess } from '@/lib/access';
import { userAvatarUrl } from '@/lib/discord';
import { Sidebar } from '@/components/Sidebar';
import { Badge } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function GuildLayout({ children, params }: { children: ReactNode; params: { guildId: string } }) {
  const { session, level, guildName } = await pageAccess(params.guildId, 'staff');
  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 p-4 md:flex-row md:p-6">
      <aside className="md:w-60 md:shrink-0">
        <div className="card mb-4 flex items-center gap-3 !p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/20 text-xl shadow-glow">🌙</div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">{guildName}</div>
            <Badge kind={level}>{level === 'admin' ? 'Admin' : 'Staff'}</Badge>
          </div>
        </div>
        <Sidebar guildId={params.guildId} level={level} />
        <div className="mt-4 hidden border-t border-midnight-line pt-4 md:block">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={userAvatarUrl(session.userId, session.avatar)} alt="" className="h-7 w-7 rounded-full" />
            <span className="truncate">{session.username}</span>
          </div>
          <div className="mt-3 flex gap-2">
            <Link href="/dashboard" className="btn-ghost flex-1 !px-2 !py-1.5 text-xs">Servers</Link>
            <form action="/api/auth/logout" method="post" className="flex-1">
              <button className="btn-ghost w-full !px-2 !py-1.5 text-xs">Log out</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
