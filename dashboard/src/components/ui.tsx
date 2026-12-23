import Link from 'next/link';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import type { UserInfo } from '@/lib/discord';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card transition hover:border-brand/50">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-2 text-3xl font-semibold text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const BADGE: Record<string, string> = {
  OPEN: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  CLOSED: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  FINISHED: 'border-brand/40 bg-brand/10 text-brand-soft',
  PUBLISHED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  REMOVED: 'border-red-500/30 bg-red-500/10 text-red-300',
  admin: 'border-brand/40 bg-brand/10 text-brand-soft',
  staff: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
};
export const Badge = ({ children, kind }: { children: ReactNode; kind: string }) => (
  <span className={clsx('badge', BADGE[kind] ?? 'border-midnight-line text-slate-300')}>{children}</span>
);

export function User({ u, id }: { u?: UserInfo; id?: string | null }) {
  if (!id && !u) return <span className="text-slate-500">—</span>;
  const info = u ?? { id: id!, name: `User …${id!.slice(-4)}`, avatar: '' };
  return (
    <span className="inline-flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {info.avatar && <img src={info.avatar} alt="" className="h-6 w-6 rounded-full" />}
      <span className="text-slate-200">{info.name}</span>
    </span>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-midnight-line p-8 text-center text-sm text-slate-400">{children}</div>
);

export function Pager({ base, page, total, size }: { base: string; page: number; total: number; size: number }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const href = (p: number) => `${base}${base.includes('?') ? '&' : '?'}page=${p}`;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
      <span>Page {page} of {pages} • {total} results</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn-ghost" href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className="btn-ghost" href={href(page + 1)}>Next</Link>}
      </div>
    </div>
  );
}
