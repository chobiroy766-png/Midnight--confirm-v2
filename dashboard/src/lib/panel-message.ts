import type { Panel, PanelCategory } from '@prisma/client';

const STYLE: Record<string, number> = { PRIMARY: 1, SECONDARY: 2, SUCCESS: 3, DANGER: 4 };

function parseEmoji(e: string | null) {
  if (!e) return undefined;
  const custom = /^<(a?):(\w+):(\d+)>$/.exec(e.trim());
  if (custom) return { name: custom[2], id: custom[3], animated: custom[1] === 'a' };
  return { name: e.trim() };
}

const colorInt = (hex?: string | null) => (hex && /^#?[0-9a-fA-F]{6}$/.test(hex) ? parseInt(hex.replace('#', ''), 16) : 0x9d4edd);

/** Builds the exact message the bot's /panel publish would post (same custom IDs, so the bot handles the buttons). */
export function buildPanelMessage(panel: Panel & { categories: PanelCategory[] }, defaultColor: string) {
  const cats = [...panel.categories].sort((a, b) => a.position - b.position);
  const lines = cats.filter((c) => c.description).map((c) => `${c.emoji ?? '•'} **${c.label}** — ${c.description}`);
  const embed: Record<string, unknown> = {
    title: panel.title,
    description: panel.description,
    color: colorInt(panel.color ?? defaultColor),
    footer: { text: panel.footer ?? 'Midnight • Carry Services' },
    timestamp: new Date().toISOString(),
  };
  if (lines.length) embed.fields = [{ name: 'Categories', value: lines.join('\n').slice(0, 1024) }];

  const components: unknown[] = [];
  for (let i = 0; i < cats.length && i < 25; i += 5) {
    components.push({
      type: 1,
      components: cats.slice(i, i + 5).map((c) => {
        const emoji = parseEmoji(c.emoji);
        return { type: 2, style: STYLE[c.style] ?? 1, label: c.label, custom_id: `p:open:${c.id}`, ...(emoji ? { emoji } : {}) };
      }),
    });
  }
  return { embeds: [embed], components };
}
