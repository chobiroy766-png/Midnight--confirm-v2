'use client';

import clsx from 'clsx';
import { useState, type ReactNode } from 'react';

export async function api<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

export type Flash = { kind: 'ok' | 'err'; text: string } | null;
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);
  async function run<T>(fn: () => Promise<T>, okText: string): Promise<T | undefined> {
    setBusy(true);
    setFlash(null);
    try {
      const r = await fn();
      setFlash({ kind: 'ok', text: okText });
      return r;
    } catch (e) {
      setFlash({ kind: 'err', text: e instanceof Error ? e.message : 'Something went wrong' });
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, flash, run, setFlash };
}

export function FlashMsg({ flash }: { flash: Flash }) {
  if (!flash) return null;
  return (
    <div className={clsx('rounded-xl border px-3 py-2 text-sm', flash.kind === 'ok' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-red-500/30 bg-red-500/10 text-red-300')}>
      {flash.text}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between rounded-xl border border-midnight-line bg-midnight-navy px-3 py-2 text-sm">
      <span>{label}</span>
      <span className={clsx('relative h-5 w-9 rounded-full transition', checked ? 'bg-brand' : 'bg-slate-600')}>
        <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

export interface Opt { id: string; name: string; color?: number }

export function RoleSelect({ roles, value, onChange }: { roles: Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-xl border border-midnight-line bg-midnight-navy p-2">
      {roles.length === 0 && <span className="text-xs text-slate-500">No roles found</span>}
      {roles.map((r) => {
        const on = value.includes(r.id);
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== r.id) : [...value, r.id])}
            className={clsx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition', on ? 'border-brand bg-brand/20 text-white' : 'border-midnight-line text-slate-400 hover:border-brand/50')}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : '#64748b' }} />
            {r.name}
          </button>
        );
      })}
    </div>
  );
}

export function ChannelSelect({ options, value, onChange, prefix = '#' }: { options: Opt[]; value: string | null | undefined; onChange: (v: string | null) => void; prefix?: string }) {
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Not set</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{prefix}{o.name}</option>
      ))}
    </select>
  );
}
