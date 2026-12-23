'use client';

import { useRouter } from 'next/navigation';
import { api, FlashMsg, useAction } from './forms';

export function VouchActions({ guildId, vouchId, status }: { guildId: string; vouchId: string; status: 'PUBLISHED' | 'REMOVED' }) {
  const router = useRouter();
  const { busy, flash, run } = useAction();
  const next = status === 'PUBLISHED' ? 'REMOVED' : 'PUBLISHED';
  return (
    <div className="flex flex-col items-end gap-2">
      <button
        disabled={busy}
        className={status === 'PUBLISHED' ? 'btn-danger' : 'btn-ghost'}
        onClick={async () => {
          if (status === 'PUBLISHED' && !confirm('Remove this vouch? Its Discord message will be deleted.')) return;
          const r = await run(() => api(`/api/guilds/${guildId}/vouches/${vouchId}`, 'PATCH', { status: next }), next === 'REMOVED' ? 'Vouch removed' : 'Vouch restored');
          if (r !== undefined) router.refresh();
        }}
      >
        {status === 'PUBLISHED' ? 'Remove' : 'Restore'}
      </button>
      <FlashMsg flash={flash && flash.kind === 'err' ? flash : null} />
    </div>
  );
}
