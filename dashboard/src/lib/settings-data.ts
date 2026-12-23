import { prisma } from './db';
import type { SettingsData } from '@/components/SettingsForm';

export async function loadSettings(guildId: string): Promise<SettingsData> {
  const s = await prisma.guildSettings.upsert({ where: { guildId }, update: {}, create: { guildId } });
  return {
    staffRoleIds: s.staffRoleIds,
    adminRoleIds: s.adminRoleIds,
    ticketCategoryId: s.ticketCategoryId,
    closedCategoryId: s.closedCategoryId,
    logChannelId: s.logChannelId,
    transcriptChannelId: s.transcriptChannelId,
    vouchChannelId: s.vouchChannelId,
    maxOpenTickets: s.maxOpenTickets,
    namingTemplate: s.namingTemplate,
    welcomeMessage: s.welcomeMessage,
    closeMessage: s.closeMessage,
    vouchRequestMessage: s.vouchRequestMessage,
    dmTranscripts: s.dmTranscripts,
    autoVouchRequest: s.autoVouchRequest,
    embedColor: s.embedColor,
  };
}
