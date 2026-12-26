// The published guide is HTML made by the kit's guide Markdown (everything the author typed is escaped, only a short list
// of tags exists). The app has no HTML view, so this turns that HTML into plain blocks the app draws natively. Pure code.

export type GuideBlock =
  | { t: 'h2' | 'h3' | 'p' | 'tip' | 'warn'; text: string; label?: string }
  | { t: 'steps'; items: string[]; start: number }
  | { t: 'ul'; items: string[] }
  | { t: 'flow'; items: Array<{ title: string; detail: string }> }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'img'; src: string; alt: string; phone: boolean; caption: string };

const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const text = (h: string): string => h.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENT[m] ?? m).replace(/\s+/g, ' ').trim();
const all = (h: string, re: RegExp): string[] => Array.from(h.matchAll(re), (m) => m[1] ?? '');
const attr = (tag: string, name: string): string => { const m = new RegExp(`${name}="([^"]*)"`).exec(tag); return m ? text(m[1]!) : ''; };
const SAFE_SRC = /^\/(?!\/)[^\s"'<>]*$/;

function figures(h: string): GuideBlock[] {
  return Array.from(h.matchAll(/<figure class="gd-fig ([^"]*)">([\s\S]*?)<\/figure>/g), (m) => {
    const img = /<img [^>]*>/.exec(m[2]!)?.[0] ?? '';
    const src = attr(img, 'src');
    const cap = /<figcaption>([\s\S]*?)<\/figcaption>/.exec(m[2]!)?.[1] ?? '';
    return SAFE_SRC.test(src) ? ({ t: 'img', src, alt: attr(img, 'alt'), phone: m[1]!.includes('phone'), caption: text(cap) } as GuideBlock) : null;
  }).filter((b): b is GuideBlock => b !== null);
}

/** A guide as installed apps read it: they know a table cell only without its attributes (the column's name the website shows on a
 *  phone), and would leave every row out. */
export const forApps = <T extends { sections: Array<{ html: string }> }>(g: T): T => ({ ...g, sections: g.sections.map((s) => ({ ...s, html: s.html.replace(/<td [^>]*>/g, '<td>') })) });

/** One published section's HTML as blocks, in reading order. Unknown markup is skipped, never shown as code. */
export function guideBlocks(html: string): GuideBlock[] {
  const out: GuideBlock[] = [];
  const re = /<(h2|h3|p|ul|ol|aside|table|figure)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  // the section and the step wrappers hold the tags above, so scanning in order is enough
  for (const m of html.matchAll(re)) {
    const [, tag, attrs, body] = m as unknown as [string, string, string, string];
    if (tag === 'h2' || tag === 'h3') out.push({ t: tag, text: text(body) });
    else if (tag === 'p') out.push({ t: 'p', text: text(body) });
    else if (tag === 'ul') out.push({ t: 'ul', items: all(body, /<li>([\s\S]*?)<\/li>/g).map(text) });
    else if (tag === 'ol' && attrs.includes('gd-flow')) {
      out.push({ t: 'flow', items: all(body, /<li>([\s\S]*?)<\/li>/g).map((li) => ({ title: text(/<span>([\s\S]*?)<\/span>/.exec(li)?.[1] ?? ''), detail: text(/<em>([\s\S]*?)<\/em>/.exec(li)?.[1] ?? '') })) });
    } else if (tag === 'ol') {
      const start = Number(/start="(\d+)"/.exec(attrs)?.[1] ?? '1');
      out.push({ t: 'steps', start, items: all(body, /<div class="gd-t">([\s\S]*?)<\/div>/g).map(text) });
    } else if (tag === 'aside') {
      const label = /<span class="gd-lbl">([\s\S]*?)<\/span>/.exec(body)?.[1];
      out.push({ t: attrs.includes('gd-box--warn') ? 'warn' : 'tip', text: text(body.replace(/<span class="gd-lbl">[\s\S]*?<\/span>/, '')), ...(label ? { label: text(label) } : {}) });
    } else if (tag === 'table') {
      out.push({ t: 'table', head: all(body, /<th[^>]*>([\s\S]*?)<\/th>/g).map(text), rows: all(body, /<tr[^>]*>([\s\S]*?)<\/tr>/g).map((r) => all(r, /<td[^>]*>([\s\S]*?)<\/td>/g).map(text)).filter((r) => r.length) });
    } else if (tag === 'figure') out.push(...figures(m[0]));
  }
  return out;
}
