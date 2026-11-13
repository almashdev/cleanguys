import type { Metadata } from "next"
import { Crumbs } from "@/components/crumbs"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { TrustBar } from "@/components/trust-bar"
import { QuoteForm } from "@/components/quote-form"

export const metadata: Metadata = pageMeta(SITE, PAGES.quote)

// ?code= from a prize game email: the code goes in the details, so staff see it on the request
export default async function QuotePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams
  const prize = typeof code === "string" && /^CG[A-Za-z0-9]{6}$/.test(code) ? code : undefined
  return (
    <>
      {/* Hero */}
      <section className="pt-32 pb-8 md:pt-40 md:pb-12 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Crumbs trail={[["Get a quote"]]} path="/quote" />
          <div className="text-center mt-6">
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-secondary-foreground">
              Get Your Free Estimate
            </h1>
            <p className="mt-6 text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto">
              Tell us about your property and the services you need.
              We will get back to you within 1 business day.
            </p>
          </div>
        </div>
      </section>

      {/* Trust Bar */}
      <TrustBar />

      {/* Quote Form */}
      <QuoteForm prizeCode={prize} />
    </>
  )
}
