import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ServiceCard } from "@/components/service-card"
import { services } from "@/lib/services"
import { servicePrices } from "@/server/facts"
import { SERVICES_HEAD } from "@/features/site-pages/copy"

interface ServiceGridProps {
  compact?: boolean
  showCTA?: boolean
  headingAs?: "h1" | "h2"
  /** Where the estimate button goes: the form on this page, or the quote page when the page has none. */
  quoteHref?: string
}

export async function ServiceGrid({ compact = false, showCTA = true, headingAs: Heading = "h2", quoteHref = "#quote" }: ServiceGridProps) {
  const from = await servicePrices()
  const CtaHeading = Heading === "h1" ? "h2" : "h3"
  return (
    <section id="services" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <Heading className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
            {SERVICES_HEAD.title}
          </Heading>
          <p className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto">
            {SERVICES_HEAD.lead}
          </p>
        </div>

        {/* Service Cards Grid */}
        <div
          className={`grid gap-6 ${
            compact
              ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
              : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {services.map((service) => (
            <ServiceCard key={service.slug} service={service} compact={compact} headingLevel={Heading === "h1" ? "h2" : "h3"} from={from[service.slug]} />
          ))}
        </div>

        {/* CTA Banner */}
        {showCTA && (
          <div className="mt-16 bg-primary rounded-2xl p-8 md:p-12 text-center">
            <CtaHeading className="font-heading text-2xl md:text-3xl font-bold text-primary-foreground mb-4">
              {SERVICES_HEAD.cta}
            </CtaHeading>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="h-auto w-full whitespace-normal text-center text-lg font-semibold px-6 py-3 min-h-14 sm:w-auto sm:px-8 sm:py-6 sm:text-xl bg-background text-foreground hover:bg-background/90"
            >
              <Link href={quoteHref}>Get a Free Estimate</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
