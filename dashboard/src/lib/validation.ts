import { z } from 'zod';
import { ApiError } from './api';
import { getChannels, getRoles } from './discord';

export const snowflake = z.string().regex(/^\d{15,25}$/, 'Invalid Discord ID');
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must look like #9D4EDD');
const optText = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === '' ? null : v)).nullish();

export const settingsSchema = z
  .object({
    staffRoleIds: z.array(snowflake).max(25).optional(),
    adminRoleIds: z.array(snowflake).max(25).optional(),
    ticketCategoryId: snowflake.nullable().optional(),
    closedCategoryId: snowflake.nullable().optional(),
    logChannelId: snowflake.nullable().optional(),
    transcriptChannelId: snowflake.nullable().optional(),
    vouchChannelId: snowflake.nullable().optional(),
    maxOpenTickets: z.number().int().min(0).max(10).optional(),
    namingTemplate: z.string().trim().min(1).max(60).regex(/^[a-zA-Z0-9{}_\- ]+$/, 'Only letters, numbers, - _ and {number} {user} {category}').optional(),
    welcomeMessage: z.string().trim().min(1).max(1000).optional(),
    closeMessage: z.string().trim().min(1).max(1000).optional(),
    vouchRequestMessage: z.string().trim().min(1).max(1000).optional(),
    dmTranscripts: z.boolean().optional(),
    autoVouchRequest: z.boolean().optional(),
    embedColor: hexColor.optional(),
  })
  .strict();

const categorySchema = z.object({
  id: z.string().min(1).max(40).optional(),
  label: z.string().trim().min(1).max(80),
  emoji: optText(64),
  description: optText(200),
  style: z.enum(['PRIMARY', 'SECONDARY', 'SUCCESS', 'DANGER']),
  staffRoleIds: z.array(snowflake).max(10),
  discordCategoryId: snowflake.nullish(),
  formQuestion: optText(45),
});

export const panelSchema = z.object({
  name: z.string().trim().min(1).max(50),
  title: z.string().trim().min(1).max(256),
  description: z.string().trim().min(1).max(2000),
  footer: optText(200),
  color: hexColor.nullish(),
  categories: z.array(categorySchema).max(25),
});
export type PanelInput = z.infer<typeof panelSchema>;

/** Rejects IDs that are not real roles / channels of this guild. */
export async function assertGuildRefs(
  guildId: string,
  refs: { roles?: string[]; categories?: (string | null | undefined)[]; textChannels?: (string | null | undefined)[] },
) {
  const [roles, channels] = await Promise.all([getRoles(guildId), getChannels(guildId)]);
  const roleIds = new Set(roles.map((r) => r.id));
  for (const r of refs.roles ?? []) if (!roleIds.has(r)) throw new ApiError(400, 'One of the selected roles does not exist in this server');
  for (const c of refs.categories ?? [])
    if (c && !channels.some((x) => x.id === c && x.type === 4)) throw new ApiError(400, 'One of the selected Discord categories does not exist');
  for (const c of refs.textChannels ?? [])
    if (c && !channels.some((x) => x.id === c && (x.type === 0 || x.type === 5))) throw new ApiError(400, 'One of the selected channels is not a text channel in this server');
}
