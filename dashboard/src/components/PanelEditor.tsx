'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ChannelSelect, Field, FlashMsg, RoleSelect, useAction, type Opt } from './forms';

export interface CatDraft {
  id?: string;
  label: string;
  emoji: string;
  description: string;
  style: 'PRIMARY' | 'SECONDARY' | 'SUCCESS' | 'DANGER';
  staffRoleIds: string[];
  discordCategoryId: string | null;
  formQuestion: string;
}
export interface PanelDraft {
  id?: string;
  name: string;
  title: string;
  description: string;
  footer: string;
  color: string;
  channelId: string | null;
  published: boolean;
  categories: CatDraft[];
}

const STYLES = [
  { v: 'PRIMARY', n: 'Purple' },
  { v: 'SECONDARY', n: 'Grey' },
  { v: 'SUCCESS', n: 'Green' },
  { v: 'DANGER', n: 'Red' },
] as const;
const STYLE_CLASS: Record<string, string> = { PRIMARY: 'bg-[#5865f2]', SECONDARY: 'bg-[#4e5058]', SUCCESS: 'bg-[#248046]', DANGER: 'bg-[#da373c]' };

export const emptyPanel = (): PanelDraft => ({ name: '', title: '', description: '', footer: '', color: '', channelId: null, published: false, categories: [] });
const emptyCat = (): CatDraft => ({ label: '', emoji: '', description: '', style: 'PRIMARY', staffRoleIds: [], discordCategoryId: null, formQuestion: '' });

export function PanelEditor({ guildId, initial, roles, textChannels, categories }: { guildId: string; initial: PanelDraft; roles: Opt[]; textChannels: Opt[]; categories: Opt[] }) {
  const router = useRouter();
  const isNew = !initial.id;
  const [p, setP] = useState<PanelDraft>(initial);
  const [open, setOpen] = useState(isNew);
  const [channel, setChannel] = useState<string | null>(initial.channelId);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const { busy, flash, run } = useAction();

  // Re-sync when the server data changes (e.g. after saving, so new categories get their real IDs).
  const sig = JSON.stringify(initial);
  useEffect(() => {
    setP(initial);
    setChannel(initial.channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const setCat = (i: number, patch: Partial<CatDraft>) => setP((x) => ({ ...x, categories: x.categories.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) }));
  const move = (i: number, d: number) =>
    setP((x) => {
      const arr = [...x.categories];
      const j = i + d;
      if (j < 0 || j >= arr.length) return x;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...x, categories: arr };
    });

  const body = () => ({
    name: p.name,
    title: p.title,
    description: p.description,
    footer: p.footer,
    color: p.color || null,
    categories: p.categories.map((c) => ({ id: c.id, label: c.label, emoji: c.emoji, description: c.description, style: c.style, staffRoleIds: c.staffRoleIds, discordCategoryId: c.discordCategoryId, formQuestion: c.formQuestion })),
  });

  async function save(): Promise<string | undefined> {
    if (p.id) {
      await api(`/api/guilds/${guildId}/panels/${p.id}`, 'PUT', body());
      return p.id;
    }
    return (await api<{ id: string }>(`/api/guilds/${guildId}/panels`, 'POST', body())).id;
  }

  return (
    <div className="card">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left">
        <span className="font-medium text-white">{isNew ? '＋ Create a new panel' : p.name}</span>
        <span className="text-xs text-slate-400">{isNew ? '' : `${p.categories.length} categories • ${p.published ? 'published' : 'not published'}`} {open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Internal name"><input className="input" maxLength={50} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
            <Field label="Embed color (optional)"><input className="input" placeholder="#9D4EDD" maxLength={7} value={p.color} onChange={(e) => setP({ ...p, color: e.target.value })} /></Field>
            <Field label="Embed title"><input className="input" maxLength={256} value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></Field>
            <Field label="Embed footer (optional)"><input className="input" maxLength={200} value={p.footer} onChange={(e) => setP({ ...p, footer: e.target.value })} /></Field>
          </div>
          <Field label="Embed description"><textarea className="input min-h-[100px]" maxLength={2000} value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label !mb-0">Ticket categories (buttons)</span>
              <button type="button" className="btn-ghost !py-1" disabled={p.categories.length >= 25} onClick={() => setP({ ...p, categories: [...p.categories, emptyCat()] })}>＋ Add category</button>
            </div>
            {p.categories.length === 0 && <div className="rounded-xl border border-dashed border-midnight-line p-4 text-center text-sm text-slate-400">Add at least one category so customers have a button to press.</div>}
            <div className="space-y-3">
              {p.categories.map((c, i) => (
                <div key={c.id ?? `new-${i}`} className="space-y-3 rounded-xl border border-midnight-line bg-midnight-navy/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm text-white ${STYLE_CLASS[c.style]}`}>{c.emoji} {c.label || 'Button preview'}</span>
                    <div className="flex gap-1">
                      <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                      <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => move(i, 1)} disabled={i === p.categories.length - 1}>↓</button>
                      <button type="button" className="btn-danger !px-2 !py-1" onClick={() => setP({ ...p, categories: p.categories.filter((_, idx) => idx !== i) })}>Remove</button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Label"><input className="input" maxLength={80} value={c.label} onChange={(e) => setCat(i, { label: e.target.value })} /></Field>
                    <Field label="Emoji"><input className="input" maxLength={64} placeholder="⚔️" value={c.emoji} onChange={(e) => setCat(i, { emoji: e.target.value })} /></Field>
                    <Field label="Button color">
                      <select className="input" value={c.style} onChange={(e) => setCat(i, { style: e.target.value as CatDraft['style'] })}>
                        {STYLES.map((s) => <option key={s.v} value={s.v}>{s.n}</option>)}
                      </select>
                    </Field>
                  </div>
                  <Field label="Description shown on the panel"><input className="input" maxLength={200} value={c.description} onChange={(e) => setCat(i, { description: e.target.value })} /></Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Question asked when opening" hint="Leave empty to open the ticket instantly.">
                      <input className="input" maxLength={45} placeholder="What do you need carried?" value={c.formQuestion} onChange={(e) => setCat(i, { formQuestion: e.target.value })} />
                    </Field>
                    <Field label="Create tickets in Discord category"><ChannelSelect options={categories} prefix="" value={c.discordCategoryId} onChange={(v) => setCat(i, { discordCategoryId: v })} /></Field>
                  </div>
                  <Field label="Extra staff roles for this category"><RoleSelect roles={roles} value={c.staffRoleIds} onChange={(v) => setCat(i, { staffRoleIds: v })} /></Field>
                </div>
              ))}
            </div>
          </div>

          <FlashMsg flash={flash} />
          {publishedUrl && <a className="text-sm text-brand-soft underline" href={publishedUrl} target="_blank" rel="noreferrer">Open published panel in Discord ↗</a>}

          <div className="flex flex-wrap items-end gap-3 border-t border-midnight-line pt-4">
            <button
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                const id = await run(save, isNew ? 'Panel created' : 'Panel saved');
                if (id) {
                  if (isNew) setP(emptyPanel());
                  router.refresh();
                }
              }}
            >
              {isNew ? 'Create panel' : 'Save changes'}
            </button>

            {!isNew && (
              <>
                <div className="min-w-[12rem]">
                  <span className="label">Publish to channel</span>
                  <ChannelSelect options={textChannels} value={channel} onChange={setChannel} />
                </div>
                <button
                  className="btn-ghost"
                  disabled={busy || !channel}
                  onClick={async () => {
                    const r = await run(async () => {
                      const id = await save();
                      return api<{ url: string }>(`/api/guilds/${guildId}/panels/${id}/publish`, 'POST', { channelId: channel });
                    }, p.published ? 'Panel saved and updated in Discord' : 'Panel saved and published to Discord');
                    if (r) {
                      setPublishedUrl(r.url);
                      router.refresh();
                    }
                  }}
                >
                  {p.published ? 'Save & update in Discord' : 'Save & publish'}
                </button>
                <button
                  className="btn-danger ml-auto"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm(`Delete panel "${p.name}"? Its posted message stays in Discord but the buttons will stop working.`)) return;
                    const r = await run(() => api(`/api/guilds/${guildId}/panels/${p.id}`, 'DELETE'), 'Panel deleted');
                    if (r !== undefined) router.refresh();
                  }}
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
