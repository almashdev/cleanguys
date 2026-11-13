import type { Metadata } from "next"
import { localBusiness } from "@almash/kit/seo"
import { Crumbs } from "@/components/crumbs"
import { JsonLd } from "@/components/json-ld"
import { QuoteForm } from "@/components/quote-form"
import { pageMeta } from "@/lib/meta"
import { SITE } from "@/lib/site"
import { facts, phoneDisplay } from "@/server/facts"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ServiceCard } from "@/components/service-card"
import { TrustBar } from "@/components/trust-bar"
import { locations, getLocationBySlug } from "@/lib/locations"
import { services } from "@/lib/services"

interface PageProps {
  params: Promise<{ city: string }>
}

export async function generateStaticParams() {
  return locations.map((location) => ({
    city: location.slug,
  }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city } = await params
  const location = getLocationBySlug(city)
  if (!location) return pageMeta(SITE, { title: "Location not found", description: "That location page does not exist. See the areas CleanGuys serves on the services page.", path: "/services", noindex: true })
  return pageMeta(SITE, { title: location.metaTitle, description: location.metaDescription, path: `/locations/${location.slug}` })
}

export default async function LocationPage({ params }: PageProps) {
  const { city } = await params
  const location = getLocationBySlug(city)

  if (!location) {
    notFound()
  }
  const f = await facts()

  return (
    <>
      {/* Hero Section */}
      <section className="pt-32 pb-16 md:pt-40 md:pb-20 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
            <div className="mb-6"><Crumbs trail={[["Services", "/services"], [location.city]]} path={`/locations/${location.slug}`} /></div>
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-secondary-foreground leading-tight">
              Exterior Property Services in {location.city}
            </h1>
            <p className="mt-8 text-xl md:text-2xl text-muted-foreground leading-relaxed">
              {location.intro}
            </p>
            <div className="mt-8">
              <Button
                asChild
                size="lg"
                className="text-xl font-semibold px-8 py-6 min-h-14"
              >
                <Link href="#quote">Get a Free Estimate in {location.city}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Line */}
      <div className="bg-background py-8 border-b border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xl text-center text-muted-foreground">
            Proudly serving {location.city} and surrounding neighbourhoods since
            2018
          </p>
        </div>
      </div>

      {/* Services */}
      <section className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl md:text-4xl font-bold text-foreground mb-8 text-center">
            Our Services in {location.city}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((service) => (
              <ServiceCard key={service.slug} service={service} compact />
            ))}
          </div>
        </div>
      </section>

      {/* Other areas: every city page links to the others and back to the services */}
      <section className="py-12 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-2xl md:text-3xl font-bold text-secondary-foreground mb-6 text-center">Other Areas We Serve</h2>
          <ul className="flex flex-wrap justify-center gap-3">
            {locations.filter((l) => l.slug !== location.slug).map((l) => (
              <li key={l.slug}><Link href={`/locations/${l.slug}`} className="inline-flex min-h-11 items-center rounded-full bg-background px-5 text-lg text-foreground hover:text-primary">Exterior services in {l.city}</Link></li>
            ))}
          </ul>
        </div>
      </section>

      <QuoteForm defaultCity={location.city} phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
      <JsonLd nodes={[localBusiness(SITE, { type: "HomeAndConstructionBusiness", description: location.metaDescription, phone: f.support_phone, email: f.support_email,
        address: { city: "Toronto", region: "ON", country: "CA" }, areaServed: [location.city] })]} />
    </>
  )
}
