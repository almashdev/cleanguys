import type { Metadata } from "next"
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

  if (!location) {
    return {
      title: "Location Not Found | CleanGuys",
    }
  }

  return {
    title: location.metaTitle,
    description: location.metaDescription,
    openGraph: {
      title: location.metaTitle,
      description: location.metaDescription,
      url: `https://cleanguys.ca/locations/${location.slug}`,
    },
    alternates: {
      canonical: `https://cleanguys.ca/locations/${location.slug}`,
    },
  }
}

export default async function LocationPage({ params }: PageProps) {
  const { city } = await params
  const location = getLocationBySlug(city)

  if (!location) {
    notFound()
  }

  return (
    <>
      {/* Hero Section */}
      <section className="pt-32 pb-16 md:pt-40 md:pb-20 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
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
                <Link href="/quote">Get a Free Estimate in {location.city}</Link>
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

      {/* CTA Section */}
      <section className="py-20 md:py-28 bg-primary">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-primary-foreground mb-6">
            Ready to Get Started?
          </h2>
          <p className="text-xl md:text-2xl text-primary-foreground/90 mb-8">
            Request your free estimate for exterior property services in{" "}
            {location.city} today.
          </p>
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="text-xl font-semibold px-8 py-6 min-h-14 bg-background text-foreground hover:bg-background/90"
          >
            <Link href="/quote">Get a Free Estimate</Link>
          </Button>
        </div>
      </section>

      {/* LocalBusiness Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            name: `CleanGuys - ${location.city}`,
            description: location.metaDescription,
            url: `https://cleanguys.ca/locations/${location.slug}`,
            telephone: "+1-647-575-3377",
            email: "book@cleanguys.ca",
            address: {
              "@type": "PostalAddress",
              addressLocality: location.city,
              addressRegion: "ON",
              addressCountry: "CA",
            },
            areaServed: location.city,
          }),
        }}
      />

      {/* Breadcrumb Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Home",
                item: "https://cleanguys.ca",
              },
              {
                "@type": "ListItem",
                position: 2,
                name: "Locations",
                item: "https://cleanguys.ca/#service-areas",
              },
              {
                "@type": "ListItem",
                position: 3,
                name: location.city,
                item: `https://cleanguys.ca/locations/${location.slug}`,
              },
            ],
          }),
        }}
      />
    </>
  )
}
