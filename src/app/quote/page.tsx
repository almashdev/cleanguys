import type { Metadata } from "next"
import { TrustBar } from "@/components/trust-bar"
import { QuoteForm } from "@/components/quote-form"

export const metadata: Metadata = {
  title: "Get a Free Estimate | CleanGuys",
  description:
    "Request your free estimate for exterior property services in Toronto and the GTA. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, and snow removal.",
  openGraph: {
    title: "Get a Free Estimate | CleanGuys",
    description:
      "Request your free estimate for exterior property services in Toronto and the GTA.",
    url: "https://cleanguys.ca/quote",
  },
  alternates: {
    canonical: "https://cleanguys.ca/quote",
  },
}

export default function QuotePage() {
  return (
    <>
      {/* Hero */}
      <section className="pt-32 pb-8 md:pt-40 md:pb-12 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-secondary-foreground">
              Get Your Free Estimate
            </h1>
            <p className="mt-6 text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto">
              Tell us about your property and the services you need.
              We&apos;ll get back to you within 1 business day.
            </p>
          </div>
        </div>
      </section>

      {/* Trust Bar */}
      <TrustBar />

      {/* Quote Form */}
      <QuoteForm standalone />
    </>
  )
}
