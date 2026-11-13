import type { Metadata } from "next"
import { faq, localBusiness } from "@almash/kit/seo"
import { HeroSection } from "@/components/hero-section"
import { ServiceGrid } from "@/components/service-grid"
import { WhyCleanGuys } from "@/components/why-cleanguys"
import { CommercialSection } from "@/components/commercial-section"
import { AboutSection } from "@/components/about-section"
import { ReviewsSection } from "@/components/reviews-section"
import { ServiceAreas } from "@/components/service-areas"
import { QuoteForm } from "@/components/quote-form"
import { JsonLd } from "@/components/json-ld"
import { HOME_FAQ } from "@/lib/faq"
import { locations } from "@/lib/locations"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { facts, phoneDisplay } from "@/server/facts"

export const metadata: Metadata = pageMeta(SITE, PAGES.home)

export default async function HomePage() {
  const f = await facts()
  return (
    <>
      <HeroSection />
      <ServiceGrid />
      <WhyCleanGuys />
      <CommercialSection />
      <AboutSection />
      <ReviewsSection googleUrl={f.reviews_google_url} homestarsUrl={f.reviews_homestars_url} />
      <ServiceAreas />
      <QuoteForm phone={f.support_phone} phoneDisplay={phoneDisplay(f.support_phone)} />
      {/* No rating markup: ratings appear only once real reviews are synced. */}
      <JsonLd nodes={[
        faq(HOME_FAQ),
        localBusiness(SITE, {
          type: "HomeAndConstructionBusiness", description: PAGES.home.description, phone: f.support_phone, email: f.support_email,
          address: { city: "Toronto", region: "ON", country: "CA" }, areaServed: locations.map((l) => l.city), priceRange: "$$",
          hours: [{ days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "08:00", closes: "18:00" }],
        }),
      ]} />
    </>
  )
}
