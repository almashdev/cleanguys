import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ServiceCard } from "@/components/service-card"
import { services } from "@/lib/services"

interface ServiceGridProps {
  compact?: boolean
  showCTA?: boolean
  headingAs?: "h1" | "h2"
}

export function ServiceGrid({ compact = false, showCTA = true, headingAs: Heading = "h2" }: ServiceGridProps) {
  const CtaHeading = Heading === "h1" ? "h2" : "h3"
  return (
    <section id="services" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <Heading className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
            Our Services
          </Heading>
          <p className="text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto">
            Professional exterior property care for homes and businesses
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
            <ServiceCard key={service.slug} service={service} compact={compact} headingLevel={Heading === "h1" ? "h2" : "h3"} />
          ))}
        </div>

        {/* CTA Banner */}
        {showCTA && (
          <div className="mt-16 bg-primary rounded-2xl p-8 md:p-12 text-center">
            <CtaHeading className="font-heading text-2xl md:text-3xl font-bold text-primary-foreground mb-4">
              Need multiple services? We can handle it all in one visit.
            </CtaHeading>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="text-xl font-semibold px-8 py-6 min-h-14 bg-background text-foreground hover:bg-background/90"
            >
              <Link href="#quote">Get a Free Estimate</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
