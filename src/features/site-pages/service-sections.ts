// The sections every service page shares, as data the website draws and the native app turns into blocks: when to book,
// how often, how a visit goes, how to get ready. The good months come from the climate normals of the place itself.
import type { VizSection } from '@almash/kit/seo-viz';
import { CHOICES, COST } from '@/lib/seo/cost';
import { climateOf, MONTHS, seasonOf, SEASON_SERVICES, VISIT, type Climate } from '@/lib/seo/season';

export const FOR_WHO: Record<'Residential' | 'Commercial' | 'Both', string> = { Residential: 'Homes', Commercial: 'Businesses', Both: 'Homes and businesses' };
/** `place` is the page's place; `near` the place the figures are published for, when that is another one. */
export interface SeasonPlace { slug: string; name: string; parent?: { slug: string; name: string } | null }
const climateFor = (p: SeasonPlace): { c: Climate; of: string } | null => {
  const own = climateOf(p.slug); if (own) return { c: own, of: p.name };
  const up = p.parent ? climateOf(p.parent.slug) : null; return up ? { c: up, of: p.parent!.name } : null;
};
const degrees = (t: number) => `${t.toFixed(1)} C`;
export function seasonSection(service: { slug: string; name: string }, place: SeasonPlace, opts: { chart?: boolean } = {}): { section: VizSection; span: string; answer: string; source: string } | null {
  const at = climateFor(place); if (!at) return null;
  const s = seasonOf(service.slug, at.c); if (!s) return null;
  const temps = MONTHS.map((m, i) => ({ m, t: at.c.temp[i]! })); const cold = temps.reduce((a, b) => (b.t < a.t ? b : a)); const hot = temps.reduce((a, b) => (b.t > a.t ? b : a));
  const answer = s.span === 'Any month' ? `Any month works. ${s.why}` : `${s.span}. ${s.why}`;
  return {
    span: s.span, answer, source: at.c.source,
    section: {
      id: 'season', heading: `When to book ${service.name.toLowerCase()} in ${place.name}`, icon: 'calendar',
      paras: [answer, `${at.of} averages ${degrees(cold.t)} in ${cold.m} and ${degrees(hot.t)} in ${hot.m}. Source: ${at.c.source}, station ${at.c.station}.`],
      stats: [{ value: s.span, label: 'Good months', icon: 'calendar' }],
      ...(opts.chart && s.span !== 'Any month' ? { chart: { caption: `Average temperature by month, ${at.of}`, bars: temps.map((x) => ({ label: x.m.slice(0, 3), value: Math.round(x.t + 40), text: degrees(x.t) })), max: 80 } } : {})
    }
  };
}
/** The good months of a service in Toronto ("April to October", "Any month"), or null when there is no rule for it. */
export const goodMonths = (slug: string): string | null => { const c = climateOf('toronto'); return (c && seasonOf(slug, c)?.span) || null; };
/** How often, how a visit goes and how to get ready. The same advice wherever the work is done. */
export function visitSections(service: { slug: string; name: string }): VizSection[] {
  const c = climateOf('toronto'); const s = c ? seasonOf(service.slug, c) : null; const name = service.name.toLowerCase();
  return [
    ...(s ? [{ id: 'often', heading: `How often to book ${name}`, icon: 'clock', paras: [s.often, 'Want it to repeat? Say so in the details and we set up the visits ahead of time.'] }] : []),
    { id: 'visit', heading: 'From your request to a finished job', icon: 'route', paras: [], timeline: VISIT.map((v) => ({ ...v })) },
    ...(s ? [{ id: 'ready', heading: 'Before the crew comes', icon: 'home', paras: [], table: { head: ['Step', 'What helps'], rows: s.ready.map((r, i) => [String(i + 1), r]) } }] : [])
  ];
}
/** What a service costs: a starting price only when an Admin has set one and shows prices, and always what changes the price. */
export function costSection(service: { slug: string; name: string; price_covers?: string | null }, fromCents: number | null = null, where = ''): VizSection[] {
  const c = COST[service.slug]; if (!c) return [];
  const from = fromCents ? `$${(fromCents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}` : null;
  return [{
    id: 'cost', heading: `What does ${service.name.toLowerCase()} cost${where}?`, icon: 'dollar',
    paras: [from ? `Prices start from ${from}${service.price_covers ? ` (${service.price_covers})` : ''} before HST. Your written quote gives the exact price for your property.` : 'We price each property in writing, free, within one business day. These are the things that move the price.', c.tip],
    ...(from ? { stats: [{ value: from, unit: 'from', label: service.name, key: true, icon: 'dollar' }] } : {}),
    table: { head: ['What we look at', 'Why it matters'], rows: c.factors.map(([a, b]) => [a, b]) }
  }];
}
/** Two ways to do the job, where people compare them. */
export function choiceSection(slug: string): VizSection[] {
  const c = CHOICES[slug];
  return c ? [{ id: 'choice', heading: c.heading, icon: 'chart', paras: [c.answer], table: { head: [...c.head], rows: c.rows.map((r) => [...r]) } }] : [];
}
/** The cost, the season, the frequency, the visit and the preparation, for a service page without a place (Toronto's normals). */
export const serviceSections = (service: { slug: string; name: string }, fromCents: number | null = null, covers: string | null = null): VizSection[] => {
  const season = seasonSection(service, { slug: 'toronto', name: 'Toronto' }, { chart: true });
  return [...costSection({ ...service, price_covers: covers }, fromCents), ...choiceSection(service.slug), ...(season ? [season.section] : []), ...visitSections(service)];
};
/** The year at a glance for every service, from Toronto's normals: the blog and notes pages while they have no posts. */
export function seasonCalendar(services: ReadonlyArray<{ slug: string; name: string }>): { rows: Array<{ slug: string; name: string; months: boolean[]; span: string }>; source: string } | null {
  const c = climateOf('toronto'); if (!c) return null;
  return { source: `${c.source}, station ${c.station}`, rows: services.filter((s) => SEASON_SERVICES.includes(s.slug)).flatMap((s) => { const x = seasonOf(s.slug, c); return x ? [{ slug: s.slug, name: s.name, months: x.months, span: x.span }] : []; }) };
}
