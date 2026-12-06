import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { faq, service as serviceLd } from '@almash/kit/seo';
import { Crumbs } from '@/components/crumbs';
import { JsonLd } from '@/components/json-ld';
import { QuoteForm } from '@/components/quote-form';
import { dollars, linkSection, shortDate, VizBoard, VizFaq } from '@/features/seo/board';
import type { VizSection, VizStat } from '@almash/kit/seo-viz';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { facts, phoneDisplay } from '@/server/facts';
import { gridBase } from '@/server/grid';
import { factSentence, seoPage } from '@/server/seo-page';
import { DOWNTOWN, km, MAX_MODS, MOD_DIMS, modBySlug, parse, pathOf, ptBySlug, PROPERTY_TYPES, servedMap, ucBySlug, USE_CASES, corePlaces, type Addr, type Area } from '@/lib/seo/grid';
import { placeBySlug, placeIndex, placeLabel, type Place } from '@/lib/seo/world';

// The grid pages (almash REQ-071): a service (or its everyday name), for a property type and/or a use case, in a place.
// A place of the service area uses that area's real figures; a place outside it says coming soon and shows no quote form.
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
const pop = (n: number) => n.toLocaleString('en-CA');
const DATA_KEYS = ['median_quote_cents', 'next_crew_date', 'distance_km'];

export interface Loaded { a: Addr; place: Place | null; area: Area | null; svc: { slug: string; name: string; summary: string; seasonal: boolean; from_price_cents: number | null }; alias: boolean; termName: string; areas: Area[] }
export async function loadGrid(a: Addr): Promise<Loaded> {
  const { areas, cat } = await gridBase();
  const t = cat.terms.find((x) => x.slug === a.term); const canon = t ? (t.canonical ?? t.slug) : a.term;
  const svc = cat.services.find((s) => s.slug === canon); if (!svc) notFound();
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) notFound();
  const area = place ? servedMap(areas).get(place.slug) ?? null : null;
  return { a, place, area, svc, alias: canon !== a.term, termName: a.term.replace(/-/g, ' '), areas };
}
const words = (l: Loaded) => {
  const pt = l.a.property ? ptBySlug(l.a.property) : null; const use = l.a.use ? ucBySlug(l.a.use) : null;
  const name = l.alias ? l.termName.replace(/^./, (c) => c.toUpperCase()) : l.svc.name;
  const mods = l.a.mods.map((m) => modBySlug(m)!.mod);
  const tag = mods.length ? `, ${mods.map((m) => m.name.toLowerCase()).join(', ')}` : '';
  const core = `${name}${pt ? ` for a ${pt.name.toLowerCase()}` : ''}${tag}`;
  const loc = l.place ? ` in ${l.place.name}` : '';
  const title = [`${core}${use ? `: ${use.name}` : ''}${loc}`, `${core}${loc}`, `${name}${tag}${loc}`, `${name}${loc}`, name].find((t) => t.length <= 60 && t.length >= 20) ?? cut(`${name}${loc}`, 60);
  return { pt, use, mods, name, core, title };
};
/** The pages that may be indexed: the service itself (with or without a property type) in a place of the service area, when the database gate for that area passes; or a service use-case page. */
async function indexable(l: Loaded): Promise<boolean> {
  if (l.alias || l.a.mods.length) return false;
  if (l.a.place) {
    if (l.a.use || !l.place || !l.area) return false;
    if (!corePlaces(l.areas).some((p) => p.slug === l.place!.slug)) return false;
    return (await seoPage(l.svc.slug, l.area.slug)).indexable;
  }
  return !!l.a.use && !l.a.property;
}

export async function gridMetadata(parts: string[]): Promise<Metadata> {
  const a = parse(parts); if (!a) return { title: 'Page not found', robots: { index: false, follow: false } };
  const l = await loadGrid(a); const w = words(l); const ok = !a.place || !!l.area;
  const where = l.place ? ` in ${placeLabel(l.place)}` : '';
  const description = cut(`${w.core}${w.use ? ` for ${w.use.audience}` : ''}${where}. ${ok ? `${l.svc.summary} Get a written quote within one business day.` : 'This place is outside our service area. Service there is coming soon.'}`, 160);
  return pageMeta(SITE, { title: w.title, description: description.length < 70 ? `${description} Serving the Greater Toronto Area.` : description, path: pathOf(a), noindex: !(await indexable(l)) });
}

export async function GridPage({ parts }: { parts: string[] }) {
  const a = parse(parts); if (!a) notFound();
  const l = await loadGrid(a); const w = words(l); const f = await facts(); const path = pathOf(a);
  const { svc, place, area } = l; const ok = !place || !!area;
  const pg = area ? await seoPage(svc.slug, area.slug) : null; const near = place ? placeIndex().nearby(place, 8) : [];
  const parent = place && place.kind === 'neighbourhood' ? placeIndex().nearestCity(place) : null;
  const hoods = place ? placeIndex().nearby(place, 40).filter((n) => n.kind === 'neighbourhood').slice(0, 12) : [];
  const stem = path.replace(/\/in\/[^/]+$/, '');
  const where = place ? ` in ${place.name}` : '';
  const dataFacts = pg ? pg.facts.filter((x) => DATA_KEYS.includes(x.key)) : [];
  const qa: Array<{ question: string; answer: string }> = [
    { question: `Does CleanGuys offer ${w.name.toLowerCase()}${where}?`, answer: place ? (ok ? `Yes. ${place.name} is inside the CleanGuys service area${area && area.name !== place.name ? `, in ${area.name}` : ''}. Send the quote request with your address and the form confirms it.` : `Not yet. ${place.name} is outside our service area, and service there is coming soon. Today we work in the Greater Toronto Area.`) : 'Yes, across the Greater Toronto Area. Send the quote request with your address.' },
    ...(w.use ? [{ question: `Is this a good fit for ${w.use.audience}?`, answer: w.use.plan }] : []),
    ...w.mods.map((m, i) => ({ question: `How does ${MOD_DIMS[modBySlug(l.a.mods[i]!)!.dim]!.label.toLowerCase()} affect ${w.name.toLowerCase()}?`, answer: m.note })),
    ...(w.pt ? [{ question: `What should a ${w.pt.name.toLowerCase()} owner tell you?`, answer: w.pt.note }] : []),
    ...dataFacts.map((x) => ({ question: x.key === 'next_crew_date' ? `When is the next crew in ${area!.name}?` : x.key === 'median_quote_cents' ? `What does ${svc.name.toLowerCase()} cost in ${area!.name}?` : `How far is ${area!.name} from the crew base?`, answer: factSentence(x, area!.name) }))
  ];
  const dist = place && place.lat !== null && place.lng !== null ? Math.round(km(place.lat, place.lng, DOWNTOWN[0], DOWNTOWN[1])) : null;
  const placeStats: VizStat[] = [
    ...(place?.population ? [{ value: pop(place.population), label: `People in ${place.name} (GeoNames)`, icon: 'users' }] : []),
    ...dataFacts.map((x): VizStat => x.key === 'median_quote_cents' ? { value: dollars(Number(x.value)), label: `Median accepted quote in ${area!.name}`, key: true, icon: 'dollar' } : x.key === 'next_crew_date' ? { value: shortDate(String(x.value)), label: `Next crew in ${area!.name}`, key: true, icon: 'calendar' } : { value: String(x.value), unit: 'km', label: `${area!.name} from the crew base`, key: true, icon: 'route' }),
    ...(dist !== null ? [{ value: String(dist), unit: 'km', label: 'From downtown Toronto', icon: 'pin' }] : [])
  ];
  const placeParas = place ? [
    ...(ok ? [] : ['This place is outside our service area. Service here is coming soon.']),
    `${place.name} is ${place.kind === 'country' ? 'a country' : place.kind === 'region' ? `in ${place.country}` : `in ${place.region || place.country}`}${place.population ? `, with a population of about ${pop(place.population)} (GeoNames)` : ''}.`,
    ...(ok && area ? [area.name === place.name ? `${place.name} is one of our service areas.` : `${place.name} is served from our ${area.name} area.`] : []),
    ...dataFacts.map((x) => factSentence(x, area!.name)),
    ...(dist !== null ? [`${place!.name} is about ${dist} km from downtown Toronto${ok ? ', so the crew plans the trip in with the rest of the day' : ''}.`] : []),
    ...(parent ? [`${place.name} sits near ${parent.name}, and crews who work there know the local streets, parking and access rules.`] : [])
  ] : [];
  const more = [
    { href: `/services/${svc.slug}`, label: `${svc.name} across the GTA` },
    ...(place ? [{ href: `/in/${place.slug}`, label: `Exterior services in ${place.name}` }] : []),
    ...(place ? near.map((n) => ({ href: `${stem}/in/${n.slug}`, label: `${w.name} in ${n.name}` })) : []),
    ...PROPERTY_TYPES.filter((p) => p.slug !== a.property).map((p) => ({ href: `/get/${svc.slug}/${p.slug}${a.mods.map((m) => `/${m}`).join('')}${a.use ? `/for/${a.use}` : ''}${a.place ? `/in/${a.place}` : ''}`, label: `${svc.name} for a ${p.name.toLowerCase()}` })),
    ...USE_CASES.filter((u) => u.slug !== a.use).map((u) => ({ href: `/get/${svc.slug}${a.property ? `/${a.property}` : ''}${a.mods.map((m) => `/${m}`).join('')}/for/${u.slug}${a.place ? `/in/${a.place}` : ''}`, label: `${svc.name}: ${u.name.toLowerCase()}` })),
    ...MOD_DIMS.flatMap((d) => (a.mods.length >= MAX_MODS && !a.mods.some((m) => modBySlug(m)!.dim === MOD_DIMS.indexOf(d)) ? [] : d.options).filter((o) => !a.mods.includes(o.slug)).slice(0, 2).map((o) => { const next = [...a.mods.filter((m) => modBySlug(m)!.dim !== MOD_DIMS.indexOf(d)), o.slug].sort((x, y) => modBySlug(x)!.dim - modBySlug(y)!.dim); return { href: pathOf({ ...a, mods: next }), label: `${svc.name}: ${o.name.toLowerCase()}` }; }))
  ];
  const sections: VizSection[] = [
    ...(w.use ? [{ id: 'use', heading: `${w.use.name}: how to plan it`, icon: 'calendar', paras: [w.use.plan, ...w.use.tips] }] : []),
    ...(w.mods.length ? [{ id: 'mods', heading: `What to know: ${w.mods.map((m) => m.name.toLowerCase()).join(', ')}`, icon: 'wrench', paras: w.mods.map((m) => m.note) }] : []),
    ...(w.pt ? [{ id: 'property', heading: `For a ${w.pt.name.toLowerCase()}`, icon: 'home', paras: [w.pt.note] }] : []),
    ...(place ? [{ id: 'place', heading: ok ? `${svc.name} in ${place.name}` : `About ${place.name}`, icon: 'pin', paras: placeParas, stats: placeStats, links: [...hoods.map((n) => ({ href: `${stem}/in/${n.slug}`, label: `${w.name} in ${n.name}` }))] }] : [])
  ];
  const trail: Array<readonly [string, string?]> = [['Services', '/services'], [svc.name, `/services/${svc.slug}`], place ? [place.name] : [w.core]];
  return (
    <>
      <section className="bg-secondary pt-32 pb-12 md:pt-40 md:pb-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Crumbs trail={trail} path={path} />
          <h1 className="mt-6 font-heading text-4xl font-bold text-secondary-foreground sm:text-5xl md:text-6xl">{w.core}{where}</h1>
          <p className="mt-6 text-xl text-muted-foreground md:text-2xl">{svc.summary}{w.use ? ` For ${w.use.audience}.` : ''}</p>
          {ok ? <p className="mt-8"><a href="#quote" className="inline-flex min-h-14 items-center rounded-md bg-primary px-8 text-xl font-semibold text-primary-foreground">Get a Free Estimate{where}</a></p> : null}
        </div>
      </section>
      <section className="bg-background py-12 md:py-16"><div className="mx-auto max-w-4xl space-y-8 px-4 sm:px-6 lg:px-8">
        <VizBoard sections={sections} />
        <VizFaq items={qa} title={`Questions about ${w.name.toLowerCase()}${where}`} />
        <VizBoard idPrefix="vzl" sections={[linkSection('more', 'More from CleanGuys', more)]} />
      </div></section>
      {ok ? <QuoteForm defaultService={svc.slug} defaultCity={area?.name ?? place?.name} defaultPropertyType={a.property === 'commercial' ? 'commercial' : a.property ? 'residential' : undefined} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} /> : null}
      <JsonLd nodes={[
        ok ? serviceLd(SITE, { name: `${w.core}${where}`, path, description: svc.summary, serviceType: svc.name, areaServed: [area?.name ?? place?.name ?? 'Greater Toronto Area'], fromPriceCents: svc.from_price_cents ?? undefined, currency: 'CAD' }) : null,
        dataFacts.length >= 3 ? faq(qa) : null
      ]} />
    </>
  );
}
