import type { Metadata } from "next"
import { Crumbs } from "@/components/crumbs"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { facts, phoneDisplay } from "@/server/facts"
import { CommercialSection } from "@/components/commercial-section"
import { ReviewsSection } from "@/components/reviews-section"
import { QuoteForm } from "@/components/quote-form"
import { COMMERCIAL } from "@/features/site-pages/copy"

export const metadata: Metadata = pageMeta(SITE, PAGES.commercial)

export default async function CommercialPage() {
  const f = await facts()
  return (
    <>
      <div className="pt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><Crumbs trail={[["Commercial"]]} path="/commercial" /></div>
        <CommercialSection expanded />
      </div>

      {/* Additional Commercial Benefits */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-secondary-foreground mb-12 text-center">
            {COMMERCIAL.whyTitle}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {COMMERCIAL.why.map((w) => (
              <div key={w.title} className="bg-background p-8 rounded-xl">
                <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">{w.title}</h3>
                <p className="text-lg text-muted-foreground leading-relaxed">{w.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ReviewsSection googleUrl={f.reviews_google_url} homestarsUrl={f.reviews_homestars_url} />
      <QuoteForm defaultPropertyType="commercial" phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
    </>
  )
}
