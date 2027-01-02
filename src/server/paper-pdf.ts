import { dateTo } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';

// One quote, invoice or receipt as a letter page. pdf-lib is loaded only when a PDF is asked for. Every number comes
// from the database (app.client_paper); nothing is worked out here.
export interface Paper {
  kind: 'quote' | 'invoice' | 'receipt' | 'statement'; number: string; status: string; at: string; job_number: string | null; service: string; name: string | null; address: { line1?: string; city?: string; postal?: string } | null;
  lines: Array<[string, number]>; totals: Array<[string, number]> | null; note?: string | null; due?: string | null; paid_at?: string | null; /** a statement: the month it covers */ month?: string | null; method?: string | null;
  from: { name: string; address: string; phone: string; email: string; hst: string };
}
const TITLE = { quote: 'Quote', invoice: 'Invoice', receipt: 'Receipt', statement: 'Statement' } as const;

/** The standard fonts print WinAnsi only: other letters lose their accent or are left out, so a name never breaks the page. */
export const printable = (v: string) => v.normalize('NFC').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, (c) => c.normalize('NFD').replace(/[^\x20-\x7E]/g, ''));

export async function paperPdf(p: Paper): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const [font, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const teal = rgb(0.055, 0.45, 0.44), grey = rgb(0.35, 0.35, 0.35), W = 612, H = 792, M = 54, R = W - M;
  let page = doc.addPage([W, H]), y = H - M;
  const down = (n: number) => { y -= n; if (y < M) { page = doc.addPage([W, H]); y = H - M; } };
  const at = (s: string, x: number, o: { size?: number; f?: typeof font; color?: typeof grey } = {}) => page.drawText(printable(s), { x, y, size: o.size ?? 10, font: o.f ?? font, color: o.color ?? rgb(0.1, 0.1, 0.1) });
  const right = (s: string, o: { size?: number; f?: typeof font } = {}) => at(s, R - (o.f ?? font).widthOfTextAtSize(printable(s), o.size ?? 10), o);
  const wrap = (s: string, width: number, size = 10) => {
    const out: string[] = [];
    for (const para of s.split('\n')) {
      let l = '';
      for (const word of printable(para).split(' ')) {
        let w = word;
        if (l && font.widthOfTextAtSize(`${l} ${w}`, size) > width) { out.push(l); l = ''; }
        while (font.widthOfTextAtSize(w, size) > width) { let n = w.length - 1; while (font.widthOfTextAtSize(w.slice(0, n), size) > width) n--; out.push(w.slice(0, n)); w = w.slice(n); }
        l = l ? `${l} ${w}` : w;
      }
      out.push(l);
    }
    return out;
  };
  doc.setTitle(`${TITLE[p.kind]} ${p.number}`);
  at(p.from.name, M, { size: 16, f: bold, color: teal }); right(`${TITLE[p.kind]} ${p.number}`, { size: 16, f: bold }); down(16);
  for (const l of [p.from.address, [p.from.phone, p.from.email].filter(Boolean).join('  '), p.from.hst ? `HST ${p.from.hst}` : ''].filter(Boolean)) { at(l, M, { size: 9, color: grey }); down(12); }
  down(14);
  const facts: Array<[string, string]> = [['Date', dateTo(p.at)], ['Month', p.month ?? ''], ['For', p.name ?? ''], ['Address', [p.address?.line1, p.address?.city, p.address?.postal].filter(Boolean).join(', ')], ['Service', p.service], ['Job', p.job_number ?? ''],
    ['Due', p.due && p.kind === 'invoice' && !p.paid_at ? longDay(p.due) : ''], ['Paid', p.kind === 'invoice' && p.paid_at ? dateTo(p.paid_at) : ''], ['Paid by', p.method ?? '']];
  for (const [k, v] of facts) if (v) { at(k, M, { color: grey }); for (const l of wrap(v, 380)) { at(l, M + 70); down(14); } }
  down(10); page.drawLine({ start: { x: M, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 1, color: teal }); down(10);
  for (const [label, cents] of p.lines) { const ls = wrap(label, 380); right(cents < 0 ? `minus ${dollars(-cents)}` : dollars(cents)); for (const l of ls) { at(l, M); down(15); } }
  down(4); page.drawLine({ start: { x: M, y: y + 10 }, end: { x: R, y: y + 10 }, thickness: 0.5, color: grey }); down(6);
  for (const [label, cents] of p.totals ?? []) { const f = ['Total', 'This invoice', 'Paid', 'Carried forward'].includes(label) ? bold : font; at(label, M + 260, { f }); right(cents < 0 ? `minus ${dollars(-cents)}` : dollars(cents), { f }); down(16); }
  if (p.note) { down(10); for (const l of wrap(p.note, R - M)) { at(l, M, { color: grey }); down(14); } }
  if (p.status === 'refunded' || p.status === 'part refunded') { down(8); at(p.status === 'refunded' ? 'Refunded in full.' : 'Refunded in part.', M, { f: bold }); }
  return doc.save();
}
/** The same page as a download, for every route that gives one. */
export const paperFile = async (p: Paper): Promise<Response> => new Response(Buffer.from(await paperPdf(p)), { headers: { 'content-type': 'application/pdf',
  'content-disposition': `attachment; filename="cleanguys-${p.kind}-${p.number.replace(/[^A-Za-z0-9-]/g, '')}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
