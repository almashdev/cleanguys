import { HeroSection } from "@/components/hero-section"
import { ServiceGrid } from "@/components/service-grid"
import { WhyCleanGuys } from "@/components/why-cleanguys"
import { CommercialSection } from "@/components/commercial-section"
import { AboutSection } from "@/components/about-section"
import { ReviewsSection } from "@/components/reviews-section"
import { ServiceAreas } from "@/components/service-areas"
import { QuoteForm } from "@/components/quote-form"

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ServiceGrid />
      <WhyCleanGuys />
      <CommercialSection />
      <AboutSection />
      <ReviewsSection />
      <ServiceAreas />
      <QuoteForm />

      {/* LocalBusiness JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            name: "CleanGuys",
            description:
              "Professional exterior property services in Toronto and the Greater Toronto Area. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, and snow removal.",
            url: "https://cleanguys.ca",
            telephone: "647-575-3377",
            email: "info@cleanguys.ca",
            address: {
              "@type": "PostalAddress",
              addressLocality: "Toronto",
              addressRegion: "ON",
              addressCountry: "CA",
            },
            areaServed: [
              "Toronto",
              "Mississauga",
              "Brampton",
              "Vaughan",
              "Markham",
              "Richmond Hill",
              "Oakville",
              "Etobicoke",
              "Scarborough",
              "North York",
            ],
            openingHoursSpecification: {
              "@type": "OpeningHoursSpecification",
              dayOfWeek: [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
              ],
              opens: "08:00",
              closes: "18:00",
            },
            priceRange: "$$",
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: "5",
              reviewCount: "50",
            },
          }),
        }}
      />
    </>
  )
}
