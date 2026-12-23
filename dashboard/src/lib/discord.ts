const API = 'https://discord.com/api/v10';

export class DiscordError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function botToken(): string {
  const t = process.env.DISCORD_TOKEN;
  if (!t) throw new Error('DISCORD_TOKEN is not set');
  return t;
}

/** Calls the Discord REST API as the bot (server-side only). Retries on 429. */
export async function discord<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${API}${path}`, {
      ...init,
      cache: 'no-store',
      headers: { Authorization: `Bot ${botToken()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    if (res.status === 429) {
      const j = (await res.json().catch(() => ({ retry_after: 1 }))) as { retry_after?: number };
      await new Promise((r) => setTimeout(r, Math.min(5000, (j.retry_after ?? 1) * 1000)));
      continue;
    }
    if (!res.ok) throw new DiscordError(res.status, await res.text().catch(() => res.statusText));
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
  throw new DiscordError(429, 'Rate limited by Discord');
}

const cache = new Map<string, { exp: number; v: unknown }>();
export async function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v as T;
  const v = await fn();
  cache.set(key, { exp: Date.now() + ttlMs, v });
  if (cache.size > 5000) cache.clear();
  return v;
}
export function invalidate(prefix: string) {
  for (const k of Array.from(cache.keys())) if (k.startsWith(prefix)) cache.delete(k);
}

export interface DRole { id: string; name: string; color: number; position: number; permissions: string; managed: boolean }
export interface DChannel { id: string; name: string; type: number; parent_id: string | null; position: number }
export interface DGuild { id: string; name: string; owner_id: string; icon: string | null }
interface DUser { id: string; username: string; global_name?: string | null; avatar: string | null }

export const getGuild = (id: string) => memo(`guild:${id}`, 60_000, () => discord<DGuild>(`/guilds/${id}`));
export const getRoles = (id: string) => memo(`roles:${id}`, 30_000, () => discord<DRole[]>(`/guilds/${id}/roles`));
export const getChannels = (id: string) => memo(`channels:${id}`, 30_000, () => discord<DChannel[]>(`/guilds/${id}/channels`));

export async function getMember(guildId: string, userId: string): Promise<{ roles: string[] } | null> {
  return memo(`member:${guildId}:${userId}`, 30_000, async () => {
    try {
      return await discord<{ roles: string[] }>(`/guilds/${guildId}/members/${userId}`);
    } catch (e) {
      if (e instanceof DiscordError && e.status === 404) return null;
      throw e;
    }
  });
}

export interface UserInfo { id: string; name: string; avatar: string }

const defaultAvatar = (id: string) => `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> BigInt(22)) % BigInt(6))}.png`;
export const userAvatarUrl = (id: string, hash: string | null | undefined) =>
  hash ? `https://cdn.discordapp.com/avatars/${id}/${hash}.png?size=64` : defaultAvatar(id);
export const guildIconUrl = (id: string, hash: string | null | undefined) =>
  hash ? `https://cdn.discordapp.com/icons/${id}/${hash}.png?size=128` : null;

export async function resolveUsers(ids: (string | null | undefined)[]): Promise<Record<string, UserInfo>> {
  const unique = Array.from(new Set(ids.filter((x): x is string => !!x && /^\d{15,25}$/.test(x)))).slice(0, 100);
  const out: Record<string, UserInfo> = {};
  for (let i = 0; i < unique.length; i += 5) {
    await Promise.all(
      unique.slice(i, i + 5).map(async (id) => {
        out[id] = await memo(`user:${id}`, 10 * 60_000, async () => {
          try {
            const u = await discord<DUser>(`/users/${id}`);
            return { id, name: u.global_name || u.username, avatar: userAvatarUrl(id, u.avatar) };
          } catch {
            return { id, name: `User …${id.slice(-4)}`, avatar: defaultAvatar(id) };
          }
        });
      }),
    );
  }
  return out;
}

export const postMessage = (channelId: string, body: unknown) =>
  discord<{ id: string }>(`/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(body) });
export const patchMessage = (channelId: string, messageId: string, body: unknown) =>
  discord<{ id: string }>(`/channels/${channelId}/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify(body) });
export const deleteMessage = (channelId: string, messageId: string) =>
  discord<void>(`/channels/${channelId}/messages/${messageId}`, { method: 'DELETE' });
