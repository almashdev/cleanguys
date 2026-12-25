// The subcontractor guide comes from the server as the kit's guide HTML (a small, fixed set of tags: the kit's own
// renderer escapes everything the author typed). This reads that HTML into blocks the app draws natively. Pure TypeScript.
export type Run = { text: string; bold?: boolean; italic?: boolean; code?: boolean };
export type GuideBlock =
  | { t: 'h3'; runs: Run[] }
  | { t: 'p'; runs: Run[] }
  | { t: 'ul'; items: Run[][] }
  | { t: 'ol'; items: Run[][] }
  | { t: 'box'; label: string | null; warn: boolean; runs: Run[] }
  | { t: 'table'; head: Run[][]; rows: Run[][][] }
  | { t: 'flow'; items: Array<{ n: string; title: Run[]; text: Run[] }> };

const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const dec = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENT[m] ?? m);

/** Inline markup (b, em, span, a) to styled runs. */
export function runs(html: string): Run[] {
  const out: Run[] = []; let bold = 0, italic = 0, code = 0;
  for (const part of html.split(/(<[^>]+>)/)) {
    if (!part) continue;
    if (part[0] === '<') {
      const m = /^<(\/?)([a-z0-9]+)([^>]*)>$/i.exec(part); if (!m) continue;
      const open = m[1] === ''; const tag = m[2]!.toLowerCase(); const d = open ? 1 : -1;
      if (tag === 'b' || tag === 'strong') bold += d; else if (tag === 'em' || tag === 'i') italic += d; else if (tag === 'span' && /gd-url/.test(m[3] ?? '')) code += d;
      continue;
    }
    const text = dec(part); if (!text) continue;
    out.push({ text, ...(bold > 0 ? { bold: true } : {}), ...(italic > 0 ? { italic: true } : {}), ...(code > 0 ? { code: true } : {}) });
  }
  return out;
}
const all = (html: string, re: RegExp) => [...html.matchAll(re)].map((m) => m[1] ?? '');

/** One guide section's HTML to blocks (the section heading itself is the card title, not a block). */
export function guideBlocks(html: string): GuideBlock[] {
  const out: GuideBlock[] = [];
  // top-level pieces, in order
  const re = /<h3[^>]*>([\s\S]*?)<\/h3>|<p[^>]*>([\s\S]*?)<\/p>|<ul[^>]*>([\s\S]*?)<\/ul>|<ol class="gd-ol"[^>]*>([\s\S]*?)<\/ol>|<ol class="gd-flow">([\s\S]*?)<\/ol>|<aside class="gd-box( gd-box--warn)?">([\s\S]*?)<\/aside>|<table[^>]*>([\s\S]*?)<\/table>/g;
  for (const m of html.matchAll(re)) {
    if (m[1] !== undefined) out.push({ t: 'h3', runs: runs(m[1]) });
    else if (m[2] !== undefined) out.push({ t: 'p', runs: runs(m[2]) });
    else if (m[3] !== undefined) out.push({ t: 'ul', items: all(m[3], /<li>([\s\S]*?)<\/li>/g).map(runs) });
    else if (m[4] !== undefined) out.push({ t: 'ol', items: all(m[4], /<div class="gd-t">([\s\S]*?)<\/div><\/li>/g).map(runs) });
    else if (m[5] !== undefined) out.push({ t: 'flow', items: [...m[5].matchAll(/<li><b>(\d+)<\/b><span>([\s\S]*?)<\/span><em>([\s\S]*?)<\/em><\/li>/g)].map((x) => ({ n: x[1]!, title: runs(x[2]!), text: runs(x[3]!) })) });
    else if (m[7] !== undefined) {
      const lbl = /^<span class="gd-lbl">([\s\S]*?)<\/span>/.exec(m[7]);
      const body = m[7].replace(/^<span class="gd-lbl">[\s\S]*?<\/span>/, '').replace(/^<div>([\s\S]*)<\/div>$/, '$1');
      out.push({ t: 'box', label: lbl ? dec(lbl[1]!) : null, warn: m[6] !== undefined, runs: runs(body) });
    } else if (m[8] !== undefined) {
      const head = all(m[8], /<th[^>]*>([\s\S]*?)<\/th>/g).map(runs);
      const rows = all(m[8], /<tr>([\s\S]*?)<\/tr>/g).map((tr) => all(tr, /<td[^>]*>([\s\S]*?)<\/td>/g).map(runs)).filter((r) => r.length);
      out.push({ t: 'table', head, rows });
    }
  }
  return out;
}
