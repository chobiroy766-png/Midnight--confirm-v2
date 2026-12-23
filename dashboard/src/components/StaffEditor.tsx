'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, Field, FlashMsg, useAction } from './forms';

export function StaffRowEditor({ guildId, userId, displayName, notes, saved }: { guildId: string; userId: string; displayName: string; notes: string; saved: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(displayName);
  const [note, setNote] = useState(notes);
  const { busy, flash, run } = useAction();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <input className="input sm:w-40" placeholder="Display name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <input className="input flex-1" placeholder="Notes" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex gap-2">
        <button
          className="btn-ghost"
          disabled={busy}
          onClick={async () => {
            const r = await run(() => api(`/api/guilds/${guildId}/staff/${userId}`, 'PUT', { displayName: name, notes: note }), 'Saved');
            if (r !== undefined) router.refresh();
          }}
        >
          Save
        </button>
        {saved && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={async () => {
              if (!confirm('Remove this staff profile (notes/display name)? Ticket history is kept.')) return;
              const r = await run(() => api(`/api/guilds/${guildId}/staff/${userId}`, 'DELETE'), 'Removed');
              if (r !== undefined) router.refresh();
            }}
          >
            Clear
          </button>
        )}
      </div>
      {flash && <FlashMsg flash={flash} />}
    </div>
  );
}

export function AddStaff({ guildId }: { guildId: string }) {
  const router = useRouter();
  const [id, setId] = useState('');
  const { busy, flash, run } = useAction();
  return (
    <form
      className="card space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run(() => api(`/api/guilds/${guildId}/staff/${id.trim()}`, 'PUT', {}), 'Staff profile added');
        if (r !== undefined) {
          setId('');
          router.refresh();
        }
      }}
    >
      <Field label="Add a staff profile by Discord user ID" hint="The user must be a member of this server. Enable Developer Mode in Discord to copy IDs.">
        <input className="input" placeholder="123456789012345678" value={id} onChange={(e) => setId(e.target.value)} />
      </Field>
      <FlashMsg flash={flash} />
      <button className="btn-primary" disabled={busy || !/^\d{15,25}$/.test(id.trim())}>Add</button>
    </form>
  );
}
