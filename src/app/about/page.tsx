import type { Metadata } from "next"
import { Crumbs } from "@/components/crumbs"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { facts, phoneDisplay } from "@/server/facts"
import { AboutSection } from "@/components/about-section"
import { WhyCleanGuys } from "@/components/why-cleanguys"
import { ReviewsSection } from "@/components/reviews-section"
import { ServiceAreas } from "@/components/service-areas"

export const metadata: Metadata = pageMeta(SITE, PAGES.about)

export default async function AboutPage() {
  const f = await facts()
  return (
    <>
      <div className="pt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><Crumbs trail={[["About"]]} path="/about" /></div>
        <AboutSection expanded />
      </div>

      {/* Our Values */}
      <section className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-12 text-center">
            Our Values
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center p-8">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Quality First
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                We never cut corners. Every job gets our full attention and
                professional care, regardless of size.
              </p>
            </div>

            <div className="text-center p-8">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Honest Communication
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Clear pricing, realistic timelines, and straightforward service.
                We say what we mean and do what we say.
              </p>
            </div>

            <div className="text-center p-8">
              <h3 className="font-heading text-2xl font-semibold text-foreground mb-4">
                Customer Focused
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Your satisfaction drives everything we do. We&apos;re not happy
                until you&apos;re happy with the results.
              </p>
            </div>
          </div>
        </div>
      </section>

      <WhyCleanGuys />
      <ReviewsSection googleUrl={f.reviews_google_url} homestarsUrl={f.reviews_homestars_url} />
      <ServiceAreas />
    </>
  )
}
