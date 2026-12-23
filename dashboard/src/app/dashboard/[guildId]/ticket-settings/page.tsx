import { pageAccess } from '@/lib/access';
import { loadMeta } from '@/lib/guild-meta';
import { loadSettings } from '@/lib/settings-data';
import { PageHeader } from '@/components/ui';
import { SettingsForm } from '@/components/SettingsForm';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { guildId: string } }) {
  await pageAccess(params.guildId, 'admin');
  const [settings, meta] = await Promise.all([loadSettings(params.guildId), loadMeta(params.guildId)]);
  return (
    <>
      <PageHeader title="Ticket settings" subtitle="Naming, limits, messages, transcripts and where tickets are created." />
      {meta.error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          Could not load channels/roles from Discord. Check the bot token and that the bot is in this server.
        </div>
      )}
      <SettingsForm guildId={params.guildId} variant="ticket" initial={settings} roles={meta.roles} textChannels={meta.textChannels} categories={meta.categories} />
    </>
  );
}
