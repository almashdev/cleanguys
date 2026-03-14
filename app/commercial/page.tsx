import type { Metadata } from "next"
import { CommercialSection } from "@/components/commercial-section"
import { ReviewsSection } from "@/components/reviews-section"
import { QuoteForm } from "@/components/quote-form"

export const metadata: Metadata = {
  title: "Commercial Exterior Property Services in Toronto & the GTA | CleanGuys",
  description:
    "Professional commercial exterior property services in Toronto and the GTA. Window cleaning, pressure washing, gutter cleaning, snow removal, and landscaping for businesses. Trusted by leading brands.",
  openGraph: {
    title: "Commercial Exterior Property Services | CleanGuys",
    description:
      "Professional commercial exterior property services in Toronto and the GTA. Trusted by leading brands like Loblaws, Walmart, and more.",
    url: "https://cleanguys.ca/commercial",
  },
  alternates: {
    canonical: "https://cleanguys.ca/commercial",
  },
}

export default function CommercialPage() {
  return (
    <>
      <div className="pt-20">
        <CommercialSection expanded />
      </div>

      {/* Additional Commercial Benefits */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-secondary-foreground mb-12 text-center">
            Why Businesses Choose CleanGuys
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Consistent Quality
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                We deliver the same professional results every time, so your
                business always looks its best. Our team follows standardized
                processes for reliable outcomes.
              </p>
            </div>

            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Flexible Scheduling
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                We work around your business hours to minimize disruption. Early
                mornings, evenings, or weekends — we accommodate your schedule.
              </p>
            </div>

            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Professional Invoicing
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Clear, detailed invoices for easy expense tracking. We offer
                monthly billing and contract options for regular service.
              </p>
            </div>

            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Multi-Location Service
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Managing multiple properties? We can service all your locations
                throughout the GTA with consistent quality and coordinated
                scheduling.
              </p>
            </div>

            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Fully Insured
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Complete peace of mind with comprehensive liability insurance.
                We&apos;re fully covered for all commercial work.
              </p>
            </div>

            <div className="bg-background p-8 rounded-xl">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Seasonal Contracts
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Lock in pricing and priority service with seasonal or annual
                maintenance contracts. Ideal for snow removal and regular
                property upkeep.
              </p>
            </div>
          </div>
        </div>
      </section>

      <ReviewsSection />
      <QuoteForm defaultPropertyType="commercial" />
    </>
  )
}
