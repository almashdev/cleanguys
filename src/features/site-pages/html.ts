// The cleaned HTML of a blog post, a guide section or a legal text, as page blocks. The sources are our own: blog HTML is
// cleaned when the post is saved, guide and legal HTML is made by the kit's Markdown (it escapes everything typed). This
// reader also drops script, style and every attribute but href, src and alt, so even odd input never reaches the app as code.
import type { Block, Run } from './doc';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: ',', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', copy: '(c)' };
export const decode = (s: string): string => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : ''; }
  return ENTITIES[e.toLowerCase()] ?? m;
});
const attr = (raw: string, name: string): string => { const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(raw); return decode(m ? (m[2] ?? m[3] ?? '') : ''); };
/** A link the app may open: https, mailto, tel, or a site path. Anything else (javascript:, data:) is dropped. */
export const safeHref = (h: string): string | null => (/^(https:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+|\/(?!\/)[^\s]*|#[A-Za-z0-9_-]+)$/.test(h.trim()) ? h.trim() : null);

type Tok = { text: string } | { tag: string; close: boolean; raw: string };
function tokens(html: string): Tok[] {
  const out: Tok[] = []; const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|<!--[\s\S]*?-->/g; let at = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m.index > at) out.push({ text: html.slice(at, m.index) });
    if (m[2]) out.push({ tag: m[2].toLowerCase(), close: m[1] === '/', raw: m[3] ?? '' });
    at = m.index + m[0].length;
  }
  if (at < html.length) out.push({ text: html.slice(at) });
  return out;
}
const join = (runs: Run[]): Run[] => {
  const out: Run[] = [];
  for (const r of runs) { const p = out[out.length - 1]; if (p && p.b === r.b && p.i === r.i && p.href === r.href) p.t += r.t; else out.push({ ...r }); }
  if (out.length) { out[0]!.t = out[0]!.t.replace(/^\s+/, ''); out[out.length - 1]!.t = out[out.length - 1]!.t.replace(/\s+$/, ''); }
  return out.filter((r) => r.t.length);
};

export function htmlToBlocks(html: string, origin: string): Block[] {
  const blocks: Block[] = [];
  type Kind = 'p' | 'h2' | 'h3' | 'li' | 'cell' | 'quote';
  let runs: Run[] = []; const st: { kind: Kind | null } = { kind: null };
  let bold = 0; let ital = 0; const hrefs: Array<string | null> = [];
  let list: { ordered: boolean; items: Run[][] } | null = null;
  let table: { head: string[]; rows: string[][]; row: string[]; header: boolean } | null = null;
  let skip = 0;
  const flushList = () => { if (list && list.items.length) blocks.push({ type: 'list', items: list.items, ordered: list.ordered || undefined }); list = null; };
  const close = () => {
    const r = join(runs); runs = [];
    const k = st.kind; st.kind = null;
    if (!k || !r.length) return;
    if (k === 'h2' || k === 'h3') blocks.push({ type: 'heading', text: r.map((x) => x.t).join(''), level: k === 'h2' ? 2 : 3 });
    else if (k === 'li') { (list ??= { ordered: false, items: [] }).items.push(r); }
    else if (k === 'cell') { table?.row.push(r.map((x) => x.t).join('')); }
    else if (k === 'quote') blocks.push({ type: 'callout', tone: /^(watch out|important)/i.test(r[0]!.t) ? 'warn' : 'tip', runs: r });
    else blocks.push({ type: 'text', runs: r });
  };
  const open = (k: Kind) => { close(); st.kind = k; };
  for (const t of tokens(html.replace(/<span\b[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, ''))) { // a drawn list number is not a word
    if ('text' in t) {
      if (skip) continue;
      const s = decode(t.text).replace(/\s+/g, ' ');
      if (!s.trim() && !st.kind) continue;
      if (!st.kind) st.kind = 'p';
      runs.push({ t: s, b: bold > 0 || undefined, i: ital > 0 || undefined, href: hrefs.length ? hrefs[hrefs.length - 1] ?? undefined : undefined });
      continue;
    }
    const { tag } = t;
    if (tag === 'script' || tag === 'style') { skip += t.close ? -1 : 1; if (skip < 0) skip = 0; continue; }
    if (skip) continue;
    if (/^h[1-6]$/.test(tag)) { if (t.close) close(); else { if (list) flushList(); open(tag === 'h1' || tag === 'h2' ? 'h2' : 'h3'); } continue; }
    switch (tag) {
      case 'p': case 'figcaption': case 'pre': if (t.close) close(); else { if (st.kind !== 'li' && st.kind !== 'cell') open('p'); } break;
      case 'blockquote': if (t.close) close(); else open('quote'); break;
      case 'ul': case 'ol': if (t.close) { close(); flushList(); } else { close(); flushList(); list = { ordered: tag === 'ol', items: [] }; } break;
      case 'li': if (t.close) close(); else open('li'); break;
      case 'table': if (t.close) { close(); if (table && (table.head.length || table.rows.length)) blocks.push({ type: 'table', head: table.head, rows: table.rows }); table = null; } else { close(); flushList(); table = { head: [], rows: [], row: [], header: false }; } break;
      case 'tr': if (t.close) { close(); if (table && table.row.length) { if (table.header && !table.head.length) table.head = table.row; else table.rows.push(table.row); table.row = []; table.header = false; } } else { close(); if (table) { table.row = []; table.header = false; } } break;
      case 'th': case 'td': if (t.close) close(); else { if (tag === 'th' && table) table.header = true; open('cell'); } break;
      case 'a': if (t.close) hrefs.pop(); else { const h = safeHref(attr(t.raw, 'href')); hrefs.push(h); } break;
      case 'b': case 'strong': bold += t.close ? -1 : 1; if (bold < 0) bold = 0; break;
      case 'i': case 'em': ital += t.close ? -1 : 1; if (ital < 0) ital = 0; break;
      case 'br': if (st.kind) runs.push({ t: '\n' }); break;
      case 'hr': close(); flushList(); blocks.push({ type: 'divider' }); break;
      case 'img': {
        close(); flushList();
        const src = attr(t.raw, 'src');
        const abs = src.startsWith('//') ? '' : src.startsWith('/') ? `${origin}${src}` : /^https:\/\//.test(src) ? src : '';
        if (abs) blocks.push({ type: 'image', src: abs, alt: attr(t.raw, 'alt') || 'Picture' });
        break;
      }
      default: if (!t.close && (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'figure' || tag === 'dl' || tag === 'dt' || tag === 'dd')) { if (st.kind !== 'li' && st.kind !== 'cell') close(); } break;
    }
  }
  close(); flushList();
  return blocks;
}
