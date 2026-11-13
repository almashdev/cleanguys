import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ServiceCard } from "@/components/service-card"
import { ReviewsSection } from "@/components/reviews-section"
import { services, getServiceBySlug, getOtherServices } from "@/lib/services"
import { Check } from "lucide-react"

interface PageProps {
  params: Promise<{ service: string }>
}

export async function generateStaticParams() {
  return services.map((service) => ({
    service: service.slug,
  }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { service: serviceSlug } = await params
  const service = getServiceBySlug(serviceSlug)

  if (!service) {
    return {
      title: "Service Not Found | CleanGuys",
    }
  }

  return {
    title: service.metaTitle,
    description: service.metaDescription,
    openGraph: {
      title: service.metaTitle,
      description: service.metaDescription,
      url: `https://cleanguys.ca/services/${service.slug}`,
      images: [
        {
          url: service.heroImage,
          width: 1200,
          height: 630,
          alt: service.name,
        },
      ],
    },
    alternates: {
      canonical: `https://cleanguys.ca/services/${service.slug}`,
    },
  }
}

export default async function ServicePage({ params }: PageProps) {
  const { service: serviceSlug } = await params
  const service = getServiceBySlug(serviceSlug)

  if (!service) {
    notFound()
  }

  const otherServices = getOtherServices(service.slug)
  const IconComponent = service.icon

  return (
    <>
      {/* Hero Section */}
      <section className="relative pt-32 pb-20 md:pt-40 md:pb-28">
        <div className="absolute inset-0 z-0">
          <Image
            src={service.heroImage}
            alt={service.name}
            fill
            className="object-cover"
            priority
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-foreground/70" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 bg-primary/20 rounded-xl flex items-center justify-center">
                <IconComponent className="h-8 w-8 text-primary-foreground" />
              </div>
            </div>
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-background leading-tight">
              {service.name} in Toronto and the GTA
            </h1>
            <p className="mt-6 text-xl md:text-2xl text-background/90 max-w-3xl">
              {service.description}
            </p>
          </div>
        </div>
      </section>

      {/* Content Section */}
      <section className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Main Content */}
            <div className="lg:col-span-2">
              {service.fullDescription.map((paragraph, index) => (
                <p
                  key={index}
                  className="text-xl text-muted-foreground leading-relaxed mb-6"
                >
                  {paragraph}
                </p>
              ))}

              {/* What's Included */}
              <div className="mt-12">
                <h2 className="font-heading text-3xl font-bold text-foreground mb-6">
                  What&apos;s Included
                </h2>
                <ul className="space-y-4">
                  {service.includes.map((item, index) => (
                    <li key={index} className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center mt-1">
                        <Check className="h-5 w-5 text-primary" />
                      </div>
                      <span className="text-xl text-foreground">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Who It's For */}
              <div className="mt-12">
                <h2 className="font-heading text-3xl font-bold text-foreground mb-4">
                  Who It&apos;s For
                </h2>
                <div className="inline-flex items-center gap-2 bg-secondary px-6 py-3 rounded-full">
                  <span className="text-xl font-medium text-secondary-foreground">
                    {service.forWho}
                  </span>
                </div>
              </div>
            </div>

            {/* Sidebar CTA */}
            <div className="lg:col-span-1">
              <div className="bg-secondary rounded-2xl p-8 sticky top-28">
                <h3 className="font-heading text-2xl font-bold text-secondary-foreground mb-4">
                  Get a Free Estimate
                </h3>
                <p className="text-lg text-muted-foreground mb-6">
                  Ready to get started? Request your free estimate for{" "}
                  {service.name.toLowerCase()} today.
                </p>
                <Button
                  asChild
                  size="lg"
                  className="w-full text-xl font-semibold py-6 min-h-14"
                >
                  <Link href="/quote">Get a Free Estimate</Link>
                </Button>
                <div className="mt-6 pt-6 border-t border-border">
                  <p className="text-lg text-muted-foreground mb-2">
                    Or call us directly:
                  </p>
                  <a
                    href="tel:+16475753377"
                    className="text-2xl font-bold text-primary hover:text-primary/80 transition-colors"
                  >
                    (647) 575-3377
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Related Services */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl md:text-4xl font-bold text-secondary-foreground mb-8 text-center">
            Other Services
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {otherServices.map((relatedService) => (
              <ServiceCard
                key={relatedService.slug}
                service={relatedService}
                compact
              />
            ))}
          </div>
        </div>
      </section>

      {/* Reviews */}
      <ReviewsSection />

      {/* Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Service",
            name: service.name,
            description: service.metaDescription,
            provider: {
              "@type": "LocalBusiness",
              name: "CleanGuys",
              telephone: "+1-647-575-3377",
              email: "book@cleanguys.ca",
            },
            areaServed: {
              "@type": "GeoCircle",
              geoMidpoint: {
                "@type": "GeoCoordinates",
                latitude: 43.6532,
                longitude: -79.3832,
              },
              geoRadius: "50000",
            },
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
                name: "Services",
                item: "https://cleanguys.ca/services",
              },
              {
                "@type": "ListItem",
                position: 3,
                name: service.name,
                item: `https://cleanguys.ca/services/${service.slug}`,
              },
            ],
          }),
        }}
      />
    </>
  )
}
