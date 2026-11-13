import type { Metadata } from "next"
import { HeroSection } from "@/components/hero-section"
import { ServiceGrid } from "@/components/service-grid"
import { WhyCleanGuys } from "@/components/why-cleanguys"
import { CommercialSection } from "@/components/commercial-section"
import { AboutSection } from "@/components/about-section"
import { ReviewsSection } from "@/components/reviews-section"
import { ServiceAreas } from "@/components/service-areas"
import { QuoteForm } from "@/components/quote-form"

export const metadata: Metadata = {
  alternates: {
    canonical: "https://cleanguys.ca",
  },
}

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

      {/* FAQPage JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "What areas does CleanGuys serve?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "CleanGuys serves Toronto and the Greater Toronto Area, including Mississauga, Brampton, Vaughan, Markham, Richmond Hill, Oakville, Etobicoke, Scarborough, and North York.",
                },
              },
              {
                "@type": "Question",
                name: "What exterior property services does CleanGuys offer?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "CleanGuys offers window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, and junk removal for both residential and commercial properties.",
                },
              },
              {
                "@type": "Question",
                name: "Is CleanGuys insured?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Yes, CleanGuys is fully insured for all residential and commercial exterior property services across the GTA.",
                },
              },
              {
                "@type": "Question",
                name: "How do I get a free estimate from CleanGuys?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Request a free estimate by filling out the online form at cleanguys.ca or by calling (647) 575-3377. We respond within 1 business day.",
                },
              },
              {
                "@type": "Question",
                name: "Does CleanGuys serve commercial properties?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Yes, CleanGuys serves commercial clients including restaurants, retail locations, office buildings, and multi-unit properties throughout the GTA.",
                },
              },
            ],
          }),
        }}
      />

      {/* LocalBusiness JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            name: "CleanGuys",
            description:
              "Professional exterior property services in Toronto and the Greater Toronto Area. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, and junk removal.",
            url: "https://cleanguys.ca",
            telephone: "+1-647-575-3377",
            email: "book@cleanguys.ca",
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
