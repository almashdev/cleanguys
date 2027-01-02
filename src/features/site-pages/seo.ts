// The content of the programmatic SEO pages (place pages, the grid, place hubs, service against service), as data: the
// sections of the kit's board, the questions and the links. The website pages draw them with the kit's board; the native
// app draws the same data as blocks (vizToBlocks). Moved out of the pages so both read one source. Pure code.
import type { VizLink, VizSection, VizStat } from '@almash/kit/seo-viz';
import { locations } from '@/lib/locations';
import type { KitText } from '@/features/kit/engine';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { DOWNTOWN, homeSlug, km, MAX_MODS, MOD_DIMS, modBySlug, oneAddress, pathOf, ptBySlug, PROPERTY_TYPES, ucBySlug, USE_CASES, type Addr, type Area } from '@/lib/seo/grid';
import { cityLocal } from '@/lib/seo/city';
import { localBoard, placeLocal } from '@/lib/seo/local';
import { placeBySlug, placeIndex, ownLabel, placeLabel, type Place, type PlaceIndex } from '@/lib/seo/world';
import { costSection, goodMonths, seasonSection, visitSections } from './service-sections';
import type { SeoFact, SeoPage } from '@/server/seo-page';
import { factSentence } from '@/server/seo-page';

export const linkSection = (id: string, heading: string, links: VizLink[]): VizSection => ({ id, heading, icon: 'route', paras: [], links });
/** Every service we offer except the ones the page is about: the same list on every page family. */
const everyService = (href: (slug: string) => string, ...not: string[]): VizLink[] => QUOTE_SERVICES.filter((s) => !not.includes(s.slug)).map((s) => ({ href: href(s.slug), label: s.name }));
/** The list bar of every page family that is not about one service: all of them, linked. */
export const allServicesSection = (): VizSection => linkSection('all', 'All our services', everyService((s) => `/services/${s}`));
/** One service against each of the others, here or in a place. A pair has one address, in alphabetical order. */
export const compareLinks = (s: { slug: string; name: string }, place?: { slug: string; name: string } | null): VizLink[] => QUOTE_SERVICES.filter((o) => o.slug !== s.slug).map((o) => {
  const [a, b] = s.slug < o.slug ? [s, o] : [o, s];
  return { href: `/versus/${a.slug}/${b.slug}${place ? `/in/${place.slug}` : ''}`, label: `${a.name} or ${b.name}${place ? ` in ${place.name}` : ''}` };
});
/** The ways from a service page into its other page families: by property, by occasion, and against another service. */
export const serviceFamilySections = (s: { slug: string; name: string }): VizSection[] => [
  linkSection('for', `${s.name} by property and occasion`, [
    ...PROPERTY_TYPES.map((p) => ({ href: `/get/${s.slug}/${p.slug}`, label: `${s.name} for ${withArticle(p.name)}` })),
    ...USE_CASES.map((u) => ({ href: `/get/${s.slug}/for/${u.slug}`, label: `${s.name}: ${u.name.toLowerCase()}` }))
  ]),
  linkSection('compare', `Compare ${s.name.toLowerCase()} with another service`, compareLinks(s))
];
/** The description of a place hub, 70 to 160 characters however long the name of the place. */
export function hubDescription(label: string, served: boolean): string {
  const full = served ? `Window cleaning, gutter cleaning, pressure washing, snow removal and more in ${label}. Get a written quote within one business day.` : `CleanGuys works in the Greater Toronto Area. Service in ${label} is coming soon.`;
  return full.length <= 160 ? full : cut(served ? `Exterior property services in ${label}. Get a written quote within one business day.` : full, 160);
}
export const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dollars = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}`;
export interface Qa { question: string; answer: string }
const pop = (n: number) => n.toLocaleString('en-CA');
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
const DATA_KEYS = ['median_quote_cents', 'next_crew_date', 'distance_km'];

// ---- /services/<service>/<place> -------------------------------------------------------------------------------------
export interface PlaceContent { qa: Qa[]; dataAnswers: number; sections: VizSection[]; sources: string[]; qaTitle: string; more: VizLink[]; title: string; where: string }
export function placeContent(pg: SeoPage, text: KitText): PlaceContent {
  const season = seasonSection(pg.service, { slug: pg.place.slug, name: pg.place.name, parent: pg.place.parent ? { slug: pg.place.parent, name: pg.place.parent_name ?? '' } : null }, { chart: true });
  const local = placeLocal(pg.place);
  const ownData = pg.facts.filter((x) => DATA_KEYS.includes(x.key));
  const qa: Qa[] = [
    { question: `Does CleanGuys offer ${pg.service.name.toLowerCase()} in ${pg.place.name}?`, answer: `Yes. ${pg.place.name} is inside the CleanGuys service area. Send the quote request with your address and the form confirms coverage right away.` },
    { question: `How do I get a price for ${pg.service.name.toLowerCase()} in ${pg.place.name}?`, answer: 'Fill in the quote request on this page. You get a request number by email and a written quote within one business day.' },
    ...(season ? [{ question: `When is the best time for ${pg.service.name.toLowerCase()} in ${pg.place.name}?`, answer: season.answer }] : []),
    ...ownData.map((x) => ({
      question: x.key === 'next_crew_date' ? `When is the next crew in ${pg.place.name}?` : x.key === 'median_quote_cents' ? `What does ${pg.service.name.toLowerCase()} cost in ${pg.place.name}?` : `How far is ${pg.place.name} from the CleanGuys crew base?`,
      answer: factSentence(x, pg.place.name)
    }))
  ];
  const sections: VizSection[] = [
    { id: 'about', heading: `${pg.service.name} in ${pg.place.name}`, icon: 'sparkle', paras: text.paragraphs },
    { id: 'steps', heading: 'How it works', icon: 'route', paras: text.steps },
    ...costSection(pg.service, pg.service.from_price_cents, ` in ${pg.place.name}`),
    ...(season ? [season.section] : []),
    ...visitSections(pg.service),
    ...(pg.facts.length ? [{ id: 'facts', heading: `${pg.service.name} in ${pg.place.name}: the local facts`, icon: 'pin', paras: pg.facts.map((x) => factSentence(x, pg.place.name)),
      stats: pg.facts.filter((x) => x.key === 'median_quote_cents' || x.key === 'next_crew_date' || x.key === 'distance_km').map((x): VizStat => x.key === 'median_quote_cents' ? { value: dollars(Number(x.value)), label: `Median accepted quote in ${pg.place.name}`, key: true, icon: 'dollar' } : x.key === 'next_crew_date' ? { value: shortDate(String(x.value)), label: `Next crew in ${pg.place.name}`, key: true, icon: 'calendar' } : { value: String(x.value), unit: 'km', label: `${pg.place.name} from the crew base`, key: true, icon: 'route' }) }] : []),
    ...local.sections
  ];
  const more: VizLink[] = [
    ...(pg.service.has_page ? [{ href: `/services/${pg.service.slug}`, label: `${pg.service.name} across the GTA` }] : []),
    ...(pg.place.has_page ? [{ href: `/locations/${pg.place.slug}`, label: `Exterior services in ${pg.place.name}` }] : []),
    ...pg.nearby.map((n) => ({ href: `/services/${pg.service.slug}/${n.slug}`, label: `${pg.service.name} in ${n.name}` })),
    ...pg.related.map((r) => ({ href: `/services/${r.slug}`, label: r.name }))
  ];
  return { qa, dataAnswers: ownData.length, sections, sources: [...new Set([...(season ? [season.source] : []), ...local.sources])], qaTitle: `Questions about ${pg.service.name.toLowerCase()} in ${pg.place.name}`, more, title: `${pg.service.name} in ${pg.place.name}`, where: pg.place.parent_name ? `${pg.place.name}, ${pg.place.parent_name}` : pg.place.name };
}

// ---- /get/... ---------------------------------------------------------------------------------------------------------
export interface Loaded { a: Addr; place: Place | null; area: Area | null; svc: { slug: string; name: string; summary: string; seasonal: boolean; from_price_cents: number | null; price_covers?: string | null }; /** the everyday names of the service, said once on the page */ also: string[]; /** the places whose services have pages of their own (homesOf) */ homes?: ReadonlySet<string> }
/** "a house", "an office". */
export const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}`;
/** A title of 20 to 60 characters: the page's words, said shorter and shorter; a few very long places run over 60. */
export function titleOf(cores: string[], place: Place | null): string {
  const fits = (t: string) => t.length >= 20 && t.length <= 60, last = cores[cores.length - 1]!, tail = ' | CleanGuys in Toronto';
  if (!place) return cores.find(fits) ?? cut(`${cores[0]!}${tail}`, 60);
  const at = [...new Set([...(cores[0]!.length < 24 ? [ownLabel(place)] : []), place.full])];
  for (const c of cores) for (const w of at) if (fits(`${c} in ${w}`)) return `${c} in ${w}`;
  // none fits: the shortest words with the whole name, over 60. Search cuts what it does not show; two places with one title are worse
  return `${last} in ${place.full}`;
}
/** A service in one or two words, for a title that has to fit. */
const BRIEF: Record<string, string> = { 'pressure-washing': 'Pressure Wash', 'driveway-sealing': 'Driveway Seal', 'gutter-cleaning': 'Gutters', 'window-cleaning': 'Windows', 'snow-removal': 'Snow', 'junk-removal': 'Junk', 'leaf-cleanup': 'Leaves', 'spring-cleanup': 'Spring Yard' };
/** The words of a page's choices: in full for its heading, shorter for its title. */
export const words = (l: Pick<Loaded, 'a' | 'svc' | 'place'>) => {
  const pt = l.a.property ? ptBySlug(l.a.property) : null; const use = l.a.use ? ucBySlug(l.a.use) : null;
  const name = l.svc.name; const mods = l.a.mods.map((m) => modBySlug(m)!.mod);
  const tag = mods.length ? `, ${mods.map((m) => m.name.toLowerCase()).join(', ')}` : '';
  const core = `${name}${pt ? ` for ${withArticle(pt.name)}` : ''}${tag}`;
  const say = (n: 'short' | 'tiny') => [pt ? pt[n] ?? pt.short ?? pt.slug : '', ...mods.map((m) => m[n] ?? m.short ?? m.slug), use ? use[n] : ''].filter(Boolean);
  const few = [name, ...say('short')], tiny = say('tiny');
  const cores = [...(use ? [`${core}: ${use.name}`] : [core]), few.join(', '), [name, ...tiny].join(', '), [BRIEF[l.svc.slug] ?? name, ...tiny].join(' ')];
  return { pt, use, mods, name, core, title: titleOf(cores, l.place) };
};
export interface GridContent { also: string | null; sources: string[]; ok: boolean; where: string; heading: string; lead: string; sections: VizSection[]; qa: Qa[]; qaTitle: string; more: VizLink[]; dataFacts: SeoFact[]; stem: string; cta: string; crumbs: Array<readonly [string, string?]> }
export function gridContent(l: Loaded, pg: SeoPage | null, path: string, idx: PlaceIndex = placeIndex()): GridContent {
  const a = l.a; const w = words(l); const { svc, place, area } = l; const ok = !place || !!area;
  const near = place ? idx.nearby(place, 8) : [];
  const parent = place && place.kind === 'neighbourhood' ? idx.nearestCity(place) : null;
  const hoods = place ? idx.nearby(place, 40).filter((n) => n.kind === 'neighbourhood').slice(0, 12) : [];
  const stem = path.replace(/\/in\/[^/]+$/, ''), inPlace = (slug: string) => oneAddress({ ...a, place: slug }, l.homes ?? new Set());
  const where = place ? ` in ${place.name}` : '';
  const season = place && ok && area ? seasonSection(svc, { slug: place.slug.replace('canada-ontario-', ''), name: place.name, parent: { slug: area.slug, name: area.name } }) : null;
  const dataFacts = pg ? pg.facts.filter((x) => DATA_KEYS.includes(x.key)) : [];
  const qa: Qa[] = [
    { question: `Does CleanGuys offer ${w.name.toLowerCase()}${where}?`, answer: place ? (ok ? `Yes. ${place.name} is inside the CleanGuys service area${area && area.name !== place.name ? `, in ${area.name}` : ''}. Send the quote request with your address and the form confirms it.` : `Not yet. ${place.name} is outside our service area, and service there is coming soon. Today we work in the Greater Toronto Area.`) : 'Yes, across the Greater Toronto Area. Send the quote request with your address.' },
    ...(season ? [{ question: `When is the best time for ${svc.name.toLowerCase()}${where}?`, answer: season.answer }] : []),
    ...(w.use ? [{ question: `Is this a good fit for ${w.use.audience}?`, answer: w.use.plan }] : []),
    ...w.mods.map((m, i) => ({ question: `How does ${MOD_DIMS[modBySlug(a.mods[i]!)!.dim]!.label.toLowerCase()} affect ${w.name.toLowerCase()}?`, answer: m.note })),
    ...(w.pt ? [{ question: `What should the owner of ${withArticle(w.pt.name)} tell you?`, answer: w.pt.note }] : []),
    ...dataFacts.map((x) => ({ question: x.key === 'next_crew_date' ? `When is the next crew in ${area!.name}?` : x.key === 'median_quote_cents' ? `What does ${svc.name.toLowerCase()} cost in ${area!.name}?` : `How far is ${area!.name} from the crew base?`, answer: factSentence(x, area!.name) }))
  ];
  const dist = place && place.lat !== null && place.lng !== null ? Math.round(km(place.lat, place.lng, DOWNTOWN[0], DOWNTOWN[1])) : null;
  const local = place && ok ? localBoard(place, idx) : { sections: [], sources: [], own: false };
  const placeStats: VizStat[] = [
    ...(place?.population && !local.own ? [{ value: pop(place.population), label: `People in ${place.name} (GeoNames)`, icon: 'users' }] : []),
    ...dataFacts.map((x): VizStat => x.key === 'median_quote_cents' ? { value: dollars(Number(x.value)), label: `Median accepted quote in ${area!.name}`, key: true, icon: 'dollar' } : x.key === 'next_crew_date' ? { value: shortDate(String(x.value)), label: `Next crew in ${area!.name}`, key: true, icon: 'calendar' } : { value: String(x.value), unit: 'km', label: `${area!.name} from the crew base`, key: true, icon: 'route' }),
    ...(dist ? [{ value: String(dist), unit: 'km', label: 'From downtown Toronto', icon: 'pin' }] : [])
  ];
  const placeParas = place ? [
    ...(ok ? [] : ['This place is outside our service area. Service here is coming soon.']),
    `${place.name} is ${place.kind === 'country' ? 'a country' : place.kind === 'region' ? `in ${place.country}` : `in ${place.region || place.country}`}${place.population && !local.own ? `, with a population of about ${pop(place.population)} (GeoNames)` : ''}.`,
    ...(ok && area ? [area.name === place.name ? `${place.name} is one of our service areas.` : `${place.name} is served from our ${area.name} area.`] : []),
    ...dataFacts.map((x) => factSentence(x, area!.name)),
    ...(dist ? [`${place!.name} is about ${dist} km from downtown Toronto${ok ? ', so the crew plans the trip in with the rest of the day' : ''}.`] : []),
    ...(parent ? [`${place.name} sits near ${parent.name}. Tell us about parking and access when you ask.`] : [])
  ] : [];
  const more: VizLink[] = [
    { href: `/services/${svc.slug}`, label: place ? `${svc.name}: price, visit and preparation` : `${svc.name} across the GTA` },
    ...(place ? [{ href: `/in/${place.slug}`, label: `Exterior services in ${place.name}` }] : []),
    ...(place ? near.map((n) => ({ href: inPlace(n.slug), label: `${w.name} in ${n.name}` })) : []),
    ...(place ? compareLinks(svc, place) : []),
    ...PROPERTY_TYPES.filter((p) => p.slug !== a.property).map((p) => ({ href: `/get/${svc.slug}/${p.slug}${a.mods.map((m) => `/${m}`).join('')}${a.use ? `/for/${a.use}` : ''}${a.place ? `/in/${a.place}` : ''}`, label: `${svc.name} for ${withArticle(p.name)}` })),
    ...(place ? [] : USE_CASES).filter((u) => u.slug !== a.use).map((u) => ({ href: `/get/${svc.slug}${a.property ? `/${a.property}` : ''}${a.mods.map((m) => `/${m}`).join('')}/for/${u.slug}${a.place ? `/in/${a.place}` : ''}`, label: `${svc.name}: ${u.name.toLowerCase()}` })),
    ...(place ? [] : MOD_DIMS).flatMap((d) => (a.mods.length >= MAX_MODS && !a.mods.some((m) => modBySlug(m)!.dim === MOD_DIMS.indexOf(d)) ? [] : d.options).filter((o) => !a.mods.includes(o.slug)).slice(0, 2).map((o) => { const next = [...a.mods.filter((m) => modBySlug(m)!.dim !== MOD_DIMS.indexOf(d)), o.slug].sort((x, y) => modBySlug(x)!.dim - modBySlug(y)!.dim); return { href: pathOf({ ...a, mods: next }), label: `${svc.name}: ${o.name.toLowerCase()}` }; }))
  ];
  const sections: VizSection[] = [
    ...(w.use ? [{ id: 'use', heading: `${w.use.name}: how to plan it`, icon: 'calendar', paras: [w.use.plan, ...w.use.tips] }] : []),
    ...(w.mods.length ? [{ id: 'mods', heading: `What to know: ${w.mods.map((m) => m.name.toLowerCase()).join(', ')}`, icon: 'wrench', paras: w.mods.map((m) => m.note) }] : []),
    ...(w.pt ? [{ id: 'property', heading: `For ${withArticle(w.pt.name)}`, icon: 'home', paras: [w.pt.note] }] : []),
    ...(place ? [{ id: 'place', heading: ok ? `${svc.name} in ${place.name}` : `About ${place.name}`, icon: 'pin', paras: placeParas, stats: placeStats, links: [...hoods.map((n) => ({ href: inPlace(n.slug), label: `${w.name} in ${n.name}` }))] }] : []),
    ...(season ? [season.section] : []),
    // only what matters for this work: the homes, the weather and the rules. Everything else about the place is on its own page (/in/<place>)
    ...local.sections.filter((s) => ['dwellings', 'climate', 'bylaws'].includes(s.id)),
    ...(place && ok ? [...costSection(svc, svc.from_price_cents), ...visitSections(svc).filter((s) => s.id !== 'visit')] : []),
    linkSection('all', 'All our services', everyService((s) => `/services/${s}`, svc.slug))
  ];
  const crumbs: Array<readonly [string, string?]> = [['Services', '/services'], [svc.name, `/services/${svc.slug}`], place ? [place.name] : [w.core]];
  return { also: l.also.length ? `Also searched as: ${l.also.join(', ')}.` : null, sources: [...new Set([...(season ? [season.source] : []), ...local.sources])], ok, where, heading: `${w.core}${where}`, lead: `${svc.summary}${w.use ? ` For ${w.use.audience}.` : ''}`, sections, qa, qaTitle: `Questions about ${w.name.toLowerCase()}${where}`, more, dataFacts, stem, cta: `Get a Free Estimate${where}`, crumbs };
}

// ---- /in ---------------------------------------------------------------------------------------------------------------
export interface PlacesContent { title: string; lead: string; cities: Array<{ name: string; note: string; href: string }>; moreTitle: string; more: VizLink[]; beyondTitle: string; beyond: string; beyondLinks: VizLink[] }
/** Where we work: the city pages, then the other municipalities of the catalogue, then what lies outside the service area. */
export function placesContent(areas: ReadonlyArray<{ slug: string; name: string; kind?: string }>): PlacesContent {
  const own = new Set(locations.map((l) => l.slug));
  return {
    title: 'Where we work', lead: 'We work across the Greater Toronto Area. Pick your city to see its services, its seasons and the local rules that matter for outdoor work.',
    cities: locations.map((l) => ({ name: l.city, note: (cityLocal(l.slug)?.hoods ?? []).slice(0, 4).map((h) => h.name).join(', '), href: `/locations/${l.slug}` })),
    moreTitle: 'Also in our service area',
    more: areas.filter((a) => a.kind === 'municipality' && !own.has(a.slug)).map((a) => ({ label: a.name, href: `/in/canada-ontario-${a.slug}` })).filter((a) => placeBySlug(a.href.slice(4))),
    beyondTitle: 'Somewhere else', beyond: 'Service outside the Greater Toronto Area is coming soon. The quote form tells you right away if your address is covered.',
    beyondLinks: [{ href: '/in/canada-ontario', label: 'Places in Ontario' }, { href: '/quote', label: 'Check your address' }]
  };
}

// ---- /in/<place> ------------------------------------------------------------------------------------------------------
export interface HubContent { sources: string[]; ok: boolean; title: string; lead: string; sections: VizSection[] }
export function hubContent(place: Place, area: Area | null, services: Array<{ slug: string; name: string }>, idx: PlaceIndex = placeIndex()): HubContent {
  const near = idx.nearby(place, 12); const kids = idx.children(place, 24); const ok = !!area;
  const board = ok ? localBoard(place, idx) : { sections: [], sources: [], own: false };
  return {
    sources: board.sources, ok, title: `Exterior services in ${place.name}`,
    lead: ok ? `${place.name} is in our service area${area.name !== place.name ? `, served from ${area.name}` : ''}. Pick a service for a written quote within one business day.` : `We work in the Greater Toronto Area. Service in ${placeLabel(place)} is coming soon.`,
    sections: [
      ...(place.population && !board.own ? [{ id: 'population', heading: `About ${place.name}`, icon: 'users', paras: [`${place.name} has about ${place.population.toLocaleString('en-CA')} people (GeoNames, CC BY 4.0).`], stats: [{ value: place.population.toLocaleString('en-CA'), label: `People in ${place.name}`, key: true, icon: 'users' }] }] : []),
      ...(ok ? board.sections : []),
      ...(ok ? [] : [allServicesSection()]),
      ...(ok ? [linkSection('services', `Services in ${place.name}`, services.map((s) => ({ href: area && place.slug === homeSlug(area) ? `/services/${s.slug}/${area.slug}` : `/get/${s.slug}/in/${place.slug}`, label: `${s.name} in ${place.name}` })))] : []),
      ...(kids.length ? [linkSection('kids', place.kind === 'country' ? 'Provinces' : 'Biggest places', kids.map((q) => ({ href: `/in/${q.slug}`, label: q.name })))] : []),
      ...(near.length ? [linkSection('near', 'Nearby places', near.map((q) => ({ href: `/in/${q.slug}`, label: q.name })))] : [])
    ]
  };
}

// ---- /versus/... ------------------------------------------------------------------------------------------------------
export interface VersusService { slug: string; name: string; summary: string; seasonal: boolean; from_price_cents: number | null; price_covers?: string | null }
export interface VersusContent { title: string; lead: string; sections: VizSection[]; path: string; ok: boolean; where: string }
export function versusContent(a: VersusService, b: VersusService, place: Place | null, ok: boolean): VersusContent {
  const path = `/versus/${a.slug}/${b.slug}${place ? `/in/${place.slug}` : ''}`; const where = place ? ` in ${place.name}` : '';
  const price = (s: VersusService) => (s.from_price_cents ? `From $${(s.from_price_cents / 100).toLocaleString('en-CA', { maximumFractionDigits: 0 })}${s.price_covers ? ` (${s.price_covers})` : ''}` : 'Written quote');
  const months = (s: VersusService) => goodMonths(s.slug) ?? (s.seasonal ? 'Seasonal' : 'Any month');
  const others = everyService((s) => `/services/${s}`, a.slug, b.slug);
  const rows: Array<[string, string, string]> = [['What it covers', a.summary, b.summary], ['Price', price(a), price(b)], ['Good months', months(a), months(b)]];
  return {
    path, ok, where, title: `${a.name} or ${b.name}${where}`, lead: 'Two services side by side: what each covers and which one fits your property.',
    sections: [
      { id: 'compare', heading: `${a.name} compared with ${b.name}`, icon: 'chart', paras: [], stats: [a, b].filter((s) => s.from_price_cents).map((s) => ({ value: dollars(s.from_price_cents!), unit: 'from', label: s.name, key: true, icon: 'dollar' })), table: { head: ['Detail', a.name, b.name], rows } },
      { id: 'both', heading: 'Booking both', icon: 'calendar', paras: [ok ? 'Ask for both on one quote request. The written quote lists each service.' : `We do not serve ${place!.name} yet. Service there is coming soon.`] },
      linkSection('links', 'Related pages', [{ href: `/services/${a.slug}`, label: a.name }, { href: `/services/${b.slug}`, label: b.name }, ...(place ? [{ href: `/in/${place.slug}`, label: `Exterior services in ${place.name}` }] : [])]),
      linkSection('all', 'All our services', others)
    ]
  };
}
