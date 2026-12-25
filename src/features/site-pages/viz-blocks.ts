import type { VizSection } from '@almash/kit/seo-viz';
import { h2, para, plain, type Blk } from './doc';

/** The kit board's sections as blocks: a heading, its text, its figures, its table and its links. */
export function vizToBlocks(sections: VizSection[]): Blk[] {
  const out: Blk[] = [];
  for (const s of sections) {
    out.push(h2(s.heading, { id: s.id }));
    for (const p of s.paras) out.push(para(p));
    if (s.stats?.length) out.push({ type: 'stats', items: s.stats.map((x) => ({ value: x.unit ? `${x.value} ${x.unit}` : x.value, label: x.label })) });
    if (s.chart) out.push({ type: 'table', head: [s.chart.caption, ''], rows: s.chart.bars.map((b) => [b.label, b.text ?? String(b.value)]) });
    if (s.timeline?.length) out.push({ type: 'list', items: s.timeline.map((t) => plain(`${t.title}. ${t.sub ?? ''}`.trim())) });
    if (s.table) out.push({ type: 'table', head: s.table.head, rows: s.table.rows });
    if (s.links?.length) out.push({ type: 'chips', items: s.links.map((l) => ({ label: l.label, href: l.href })) });
  }
  return out;
}
