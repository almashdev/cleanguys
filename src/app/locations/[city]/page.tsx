import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowRight, ExternalLink } from "lucide-react"
import { localBusiness } from "@almash/kit/seo"
import { Crumbs } from "@/components/crumbs"
import { JsonLd } from "@/components/json-ld"
import { QuoteForm } from "@/components/quote-form"
import { Button } from "@/components/ui/button"
import { CITY } from "@/features/site-pages/copy"
import { SeasonStrip } from "@/features/seo/SeasonStrip"
import { locations, getLocationBySlug } from "@/lib/locations"
import { pageMeta } from "@/lib/meta"
import { cityLocal } from "@/lib/seo/city"
import { getServiceBySlug } from "@/lib/services"
import { SITE } from "@/lib/site"
import { facts, phoneDisplay, servicePrices } from "@/server/facts"

interface PageProps {
  params: Promise<{ city: string }>
}

export async function generateStaticParams() {
  return locations.map((location) => ({ city: location.slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city } = await params
  const location = getLocationBySlug(city)
  if (!location) return pageMeta(SITE, { title: "Location not found", description: "That location page does not exist. See the areas CleanGuys serves on the services page.", path: "/services", noindex: true })
  return pageMeta(SITE, { title: location.metaTitle, description: location.metaDescription, path: `/locations/${location.slug}` })
}

const WRAP = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
const H2 = "font-heading text-3xl md:text-4xl font-bold text-foreground"
const CHIP = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-5 py-2 text-lg text-foreground hover:border-primary hover:text-primary"

// One city: its homes, what they need, the season, the municipality's rules, the neighbourhoods and the places around it.
// The content is src/lib/seo/city.ts; the native app shows the same data through locationDoc.
export default async function LocationPage({ params }: PageProps) {
  const { city } = await params
  const location = getLocationBySlug(city)
  const d = cityLocal(city)
  if (!location || !d) notFound()
  const [f, from] = await Promise.all([facts(), servicePrices()])
  const top = Math.max(...d.homes.bars.map((b) => b.value))

  return (
    <>
      <section className="pt-32 pb-12 md:pt-40 md:pb-16 bg-secondary">
        <div className={WRAP}>
          <div className="max-w-4xl">
            <div className="mb-6"><Crumbs trail={[["Services", "/services"], [d.city]]} path={`/locations/${d.slug}`} /></div>
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-secondary-foreground leading-tight">
              Exterior Property Services in {d.city}
            </h1>
            <p className="mt-6 text-xl md:text-2xl text-muted-foreground leading-relaxed">{d.lead}</p>
            <div className="mt-8">
              <Button asChild size="lg" className="h-auto max-w-full whitespace-normal text-center text-xl font-semibold px-8 py-4 min-h-14">
                <Link href="#quote">Get a Free Estimate in {d.city}</Link>
              </Button>
            </div>
          </div>
          <dl className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
            {d.stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse justify-end bg-background p-5 md:p-6">
                <dt className="mt-1 text-base text-muted-foreground">{s.label}</dt>
                <dd className="font-heading text-3xl md:text-4xl font-bold text-primary">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="py-14 md:py-20 bg-background" aria-labelledby="homes">
        <div className={`${WRAP} grid gap-10 lg:grid-cols-2 lg:gap-16`}>
          <div>
            <h2 id="homes" className={H2}>{CITY.homes(d.city)}</h2>
            <p className="mt-6 text-xl text-muted-foreground leading-relaxed">{d.homes.text}</p>
          </div>
          <figure>
            <figcaption className="text-lg font-semibold text-foreground">{d.homes.caption}</figcaption>
            <ul className="mt-4 space-y-3">
              {d.homes.bars.map((b) => (
                <li key={b.label}>
                  <div className="flex justify-between gap-4 text-base text-foreground"><span>{b.label}</span><span className="shrink-0 font-semibold tabular-nums">{b.text}</span></div>
                  <div className="mt-1 h-3 rounded-full bg-secondary" aria-hidden="true"><div className="h-3 rounded-full bg-primary" style={{ width: `${(b.value / top) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground">Source: {d.homes.source}.</p>
          </figure>
        </div>
      </section>

      <section className="py-14 md:py-20 bg-secondary" aria-labelledby="book">
        <div className={WRAP}>
          <h2 id="book" className={H2}>{CITY.services(d.city)}</h2>
          <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {d.services.map((s) => {
              const Icon = getServiceBySlug(s.slug)!.icon
              return (
                <li key={s.slug}>
                  <Link href={s.href} className="group flex h-full flex-col rounded-xl border border-border bg-background p-6 hover:border-primary">
                    <span className="flex items-center gap-4">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10"><Icon className="h-6 w-6 text-primary" aria-hidden="true" /></span>
                      <span className="font-heading text-2xl font-semibold text-foreground group-hover:text-primary">{s.name}</span>
                      <ArrowRight className="ml-auto h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                    </span>
                    <span className="mt-4 text-lg text-muted-foreground leading-relaxed">{s.note}</span>
                    {from[s.slug] ? <span className="mt-3 text-lg font-semibold text-foreground">{from[s.slug]}</span> : null}
                  </Link>
                </li>
              )
            })}
          </ul>
          <ul className="mt-6 flex flex-wrap gap-3">
            {d.others.map((s) => <li key={s.slug}><Link href={s.href} className={CHIP}>{s.name} in {d.city}</Link></li>)}
          </ul>
        </div>
      </section>

      <section className="py-14 md:py-20 bg-background" aria-labelledby="season">
        <div className={WRAP}>
          <h2 id="season" className={H2}>{CITY.season(d.city)}</h2>
          <p className="mt-6 max-w-3xl text-xl text-muted-foreground leading-relaxed">{d.season.text}</p>
          <SeasonStrip season={d.season} />
          <p className="mt-4 text-sm text-muted-foreground">Average temperature by month at {d.season.station}. Source: {d.season.source}.</p>
        </div>
      </section>

      <section className="py-14 md:py-20 bg-secondary" aria-labelledby="rules">
        <div className={WRAP}>
          <h2 id="rules" className={H2}>{CITY.rules(d.city)}</h2>
          <ul className="mt-8 grid gap-5 lg:grid-cols-3">
            {d.rules.map((r) => (
              <li key={r.title} className="flex flex-col rounded-xl border border-border bg-background p-6">
                <h3 className="font-heading text-2xl font-semibold text-foreground">{r.title}</h3>
                <p className="mt-3 grow text-lg text-muted-foreground leading-relaxed">{r.text}</p>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-base text-primary underline underline-offset-4">{r.source}<ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-base text-muted-foreground">
            Read in December 2026. Rules change, so check the current text.
            {d.bylaws ? <> <a href={d.bylaws.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4 hover:text-primary">{d.bylaws.label}</a></> : null}
          </p>
        </div>
      </section>

      <section className="py-14 md:py-20 bg-background" aria-labelledby="hoods">
        <div className={`${WRAP} grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16`}>
          <div>
            <h2 id="hoods" className={H2}>{CITY.hoods(d.city)}</h2>
            <p className="mt-6 text-xl text-muted-foreground leading-relaxed">{d.hoodsText}</p>
            <ul className="mt-6 flex flex-wrap gap-3">
              {d.hoods.map((h) => <li key={h.href}><Link href={h.href} className={CHIP}>{h.name}{h.people ? <span className="text-base text-muted-foreground tabular-nums">{h.people}<span className="sr-only"> people</span></span> : null}</Link></li>)}
            </ul>
          </div>
          <div>
            <h2 className={H2}>{CITY.nearby}</h2>
            <ul className="mt-6 divide-y divide-border">
              {d.nearby.map((n) => (
                <li key={n.slug}><Link href={`/locations/${n.slug}`} className="flex min-h-12 items-center justify-between gap-4 text-lg text-foreground hover:text-primary"><span>{n.city}</span><span className="text-base text-muted-foreground tabular-nums">{n.km} km</span></Link></li>
              ))}
            </ul>
          </div>
        </div>
        <p className={`${WRAP} mt-10 text-sm text-muted-foreground`}>
          Sources: {d.sources.map((s, i) => <span key={s.url}>{i ? "; " : ""}<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.name}</a></span>)}.
        </p>
      </section>

      <QuoteForm defaultCity={d.city} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
      <JsonLd nodes={[localBusiness(SITE, { type: "HomeAndConstructionBusiness", description: location.metaDescription, phone: f.support_phone, email: f.support_email,
        address: { city: "Toronto", region: "ON", country: "CA" }, areaServed: [d.city] })]} />
    </>
  )
}
