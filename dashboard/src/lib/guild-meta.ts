import { getChannels, getRoles } from './discord';

export interface MetaOpt { id: string; name: string; color?: number }
export interface GuildMeta { roles: MetaOpt[]; textChannels: MetaOpt[]; categories: MetaOpt[]; error: boolean }

export async function loadMeta(guildId: string): Promise<GuildMeta> {
  try {
    const [roles, channels] = await Promise.all([getRoles(guildId), getChannels(guildId)]);
    return {
      roles: roles.filter((r) => r.id !== guildId && !r.managed).sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, name: r.name, color: r.color })),
      textChannels: channels.filter((c) => c.type === 0 || c.type === 5).sort((a, b) => a.position - b.position).map((c) => ({ id: c.id, name: c.name })),
      categories: channels.filter((c) => c.type === 4).sort((a, b) => a.position - b.position).map((c) => ({ id: c.id, name: c.name })),
      error: false,
    };
  } catch {
    return { roles: [], textChannels: [], categories: [], error: true };
  }
}
