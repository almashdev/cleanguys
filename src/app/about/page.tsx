import type { Metadata } from "next"
import { AboutSection } from "@/components/about-section"
import { WhyCleanGuys } from "@/components/why-cleanguys"
import { ReviewsSection } from "@/components/reviews-section"
import { ServiceAreas } from "@/components/service-areas"

export const metadata: Metadata = {
  title: "About Us | CleanGuys",
  description:
    "Learn about CleanGuys, Toronto's trusted exterior property services company since 2018. Professional window cleaning, gutter cleaning, pressure washing, and more for homes and businesses.",
  openGraph: {
    title: "About CleanGuys | Exterior Property Services Since 2018",
    description:
      "Learn about CleanGuys, Toronto's trusted exterior property services company since 2018.",
    url: "https://cleanguys.ca/about",
  },
  alternates: {
    canonical: "https://cleanguys.ca/about",
  },
}

export default function AboutPage() {
  return (
    <>
      <div className="pt-20">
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
      <ReviewsSection />
      <ServiceAreas />
    </>
  )
}
