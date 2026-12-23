import type { Message, TextChannel } from 'discord.js';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function buildTranscript(channel: TextChannel, title: string): Promise<{ html: string; count: number }> {
  const all: Message[] = [];
  let before: string | undefined;
  while (all.length < 5000) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (batch.size === 0) break;
    all.push(...batch.values());
    before = batch.last()!.id;
    if (batch.size < 100) break;
  }
  all.reverse();

  const rows = all
    .map((m) => {
      const attachments = [...m.attachments.values()]
        .map((a) => `<div class="att"><a href="${esc(a.url)}">${esc(a.name ?? 'attachment')}</a></div>`)
        .join('');
      const embeds = m.embeds
        .map((e) => `<div class="emb"><b>${esc(e.title ?? '')}</b><div>${esc(e.description ?? '')}</div></div>`)
        .join('');
      return `<div class="msg"><img src="${esc(m.author.displayAvatarURL({ size: 64 }))}" alt=""/><div><span class="name">${esc(
        m.author.tag,
      )}</span> <span class="time">${m.createdAt.toISOString()}</span><div class="body">${esc(m.content)}</div>${attachments}${embeds}</div></div>`;
    })
    .join('\n');

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{background:#100d16;color:#e8e3f0;font-family:system-ui,sans-serif;margin:0;padding:24px}
h1{color:#9d4edd}.msg{display:flex;gap:12px;padding:8px 0;border-bottom:1px solid #1f1a2b}
.msg img{width:36px;height:36px;border-radius:50%}.name{font-weight:600;color:#c77dff}
.time{font-size:11px;color:#8b82a0}.body{white-space:pre-wrap;word-break:break-word}
.emb{border-left:3px solid #9d4edd;padding:4px 10px;margin-top:4px;background:#17131f}
a{color:#c77dff}</style></head><body><h1>${esc(title)}</h1><p>${all.length} messages</p>${rows}</body></html>`;
  return { html, count: all.length };
}
