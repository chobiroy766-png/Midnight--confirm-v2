'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ChannelSelect, Field, FlashMsg, RoleSelect, Toggle, useAction, type Opt } from './forms';

export interface SettingsData {
  staffRoleIds: string[];
  adminRoleIds: string[];
  ticketCategoryId: string | null;
  closedCategoryId: string | null;
  logChannelId: string | null;
  transcriptChannelId: string | null;
  vouchChannelId: string | null;
  maxOpenTickets: number;
  namingTemplate: string;
  welcomeMessage: string;
  closeMessage: string;
  vouchRequestMessage: string;
  dmTranscripts: boolean;
  autoVouchRequest: boolean;
  embedColor: string;
}

type Variant = 'ticket' | 'server' | 'roles';

export function SettingsForm({ guildId, variant, initial, roles, textChannels, categories }: { guildId: string; variant: Variant; initial: SettingsData; roles: Opt[]; textChannels: Opt[]; categories: Opt[] }) {
  const router = useRouter();
  const [s, setS] = useState<SettingsData>(initial);
  const { busy, flash, run } = useAction();
  const set = <K extends keyof SettingsData>(k: K, v: SettingsData[K]) => setS((p) => ({ ...p, [k]: v }));

  function payload() {
    if (variant === 'roles') return { staffRoleIds: s.staffRoleIds, adminRoleIds: s.adminRoleIds };
    if (variant === 'server') return { vouchChannelId: s.vouchChannelId, logChannelId: s.logChannelId, embedColor: s.embedColor };
    return {
      ticketCategoryId: s.ticketCategoryId,
      closedCategoryId: s.closedCategoryId,
      transcriptChannelId: s.transcriptChannelId,
      maxOpenTickets: s.maxOpenTickets,
      namingTemplate: s.namingTemplate,
      welcomeMessage: s.welcomeMessage,
      closeMessage: s.closeMessage,
      vouchRequestMessage: s.vouchRequestMessage,
      dmTranscripts: s.dmTranscripts,
      autoVouchRequest: s.autoVouchRequest,
    };
  }

  return (
    <form
      className="card space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => api(`/api/guilds/${guildId}/settings`, 'PUT', payload()), 'Saved. The bot uses these settings immediately.');
        if (r !== undefined) router.refresh();
      }}
    >
      {(variant === 'roles') && (
        <>
          <Field label="Staff roles" hint="Can claim, finish and close tickets and use the dashboard (tickets & vouches).">
            <RoleSelect roles={roles} value={s.staffRoleIds} onChange={(v) => set('staffRoleIds', v)} />
          </Field>
          <Field label="Admin roles" hint="Full dashboard access, /setup and /panel. Members with Manage Server or Administrator are always admins.">
            <RoleSelect roles={roles} value={s.adminRoleIds} onChange={(v) => set('adminRoleIds', v)} />
          </Field>
        </>
      )}

      {variant === 'server' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vouch channel" hint="Where completed vouches are published."><ChannelSelect options={textChannels} value={s.vouchChannelId} onChange={(v) => set('vouchChannelId', v)} /></Field>
          <Field label="Log channel" hint="Ticket opened/claimed/closed events."><ChannelSelect options={textChannels} value={s.logChannelId} onChange={(v) => set('logChannelId', v)} /></Field>
          <Field label="Embed color" hint="Default color for bot embeds.">
            <div className="flex items-center gap-3">
              <input type="color" value={s.embedColor} onChange={(e) => set('embedColor', e.target.value.toUpperCase())} className="h-10 w-12 cursor-pointer rounded-lg border border-midnight-line bg-transparent" />
              <input className="input" value={s.embedColor} maxLength={7} onChange={(e) => set('embedColor', e.target.value)} />
            </div>
          </Field>
        </div>
      )}

      {variant === 'ticket' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Open tickets category" hint="Discord category where new tickets are created."><ChannelSelect options={categories} prefix="" value={s.ticketCategoryId} onChange={(v) => set('ticketCategoryId', v)} /></Field>
            <Field label="Closed tickets category" hint="Closed tickets are moved here (optional)."><ChannelSelect options={categories} prefix="" value={s.closedCategoryId} onChange={(v) => set('closedCategoryId', v)} /></Field>
            <Field label="Transcript channel" hint="Falls back to the log channel when empty."><ChannelSelect options={textChannels} value={s.transcriptChannelId} onChange={(v) => set('transcriptChannelId', v)} /></Field>
            <Field label="Max open tickets per user" hint="0 = unlimited."><input type="number" min={0} max={10} className="input" value={s.maxOpenTickets} onChange={(e) => set('maxOpenTickets', Math.max(0, Math.min(10, parseInt(e.target.value || '0', 10))))} /></Field>
            <Field label="Channel naming" hint="Use {number}, {user} and {category}."><input className="input" maxLength={60} value={s.namingTemplate} onChange={(e) => set('namingTemplate', e.target.value)} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle label="DM transcripts to customers" checked={s.dmTranscripts} onChange={(v) => set('dmTranscripts', v)} />
            <Toggle label="Request a vouch when finished" checked={s.autoVouchRequest} onChange={(v) => set('autoVouchRequest', v)} />
          </div>
          <Field label="Welcome message"><textarea className="input min-h-[80px]" maxLength={1000} value={s.welcomeMessage} onChange={(e) => set('welcomeMessage', e.target.value)} /></Field>
          <Field label="Close message"><textarea className="input min-h-[60px]" maxLength={1000} value={s.closeMessage} onChange={(e) => set('closeMessage', e.target.value)} /></Field>
          <Field label="Vouch request message"><textarea className="input min-h-[60px]" maxLength={1000} value={s.vouchRequestMessage} onChange={(e) => set('vouchRequestMessage', e.target.value)} /></Field>
        </>
      )}

      <FlashMsg flash={flash} />
      <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>
  );
}
