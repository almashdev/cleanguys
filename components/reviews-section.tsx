import { ExternalLink } from "lucide-react"
import { ReviewCard, type Review } from "@/components/review-card"

const reviews: Review[] = [
  {
    id: "1",
    author: "Michael T.",
    platform: "Google",
    rating: 5,
    text: "CleanGuys did an amazing job on our windows and gutters. Professional, on time, and the results were fantastic. Highly recommend!",
  },
  {
    id: "2",
    author: "Sarah L.",
    platform: "HomeStars",
    rating: 5,
    text: "We've used CleanGuys for pressure washing and driveway sealing. The team was friendly and thorough. Our driveway looks brand new!",
  },
  {
    id: "3",
    author: "David K.",
    platform: "Google",
    rating: 5,
    text: "Excellent service from start to finish. They showed up when they said they would and did a great job. Will definitely use again.",
  },
  {
    id: "4",
    author: "Jennifer M.",
    platform: "HomeStars",
    rating: 5,
    text: "CleanGuys has been maintaining our commercial property for two years now. Reliable, professional, and always delivers quality work.",
  },
]

export function ReviewsSection() {
  return (
    <section id="reviews" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
            What Our Clients Say
          </h2>
          <p className="text-xl md:text-2xl text-muted-foreground">
            Rated 5 stars on Google and HomeStars
          </p>
        </div>

        {/* Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {reviews.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>

        {/* Review Links */}
        <div className="mt-12 flex flex-col sm:flex-row justify-center items-center gap-6">
          <a
            href="https://www.google.com/search?q=cleanguys+toronto+reviews"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-lg font-medium text-primary hover:text-primary/80 transition-colors min-h-12"
          >
            <span>See All Google Reviews</span>
            <ExternalLink className="h-5 w-5" />
          </a>
          <span className="hidden sm:block text-muted-foreground">|</span>
          <a
            href="https://homestars.com/companies/cleanguys"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-lg font-medium text-primary hover:text-primary/80 transition-colors min-h-12"
          >
            <span>See Us on HomeStars</span>
            <ExternalLink className="h-5 w-5" />
          </a>
        </div>
      </div>
    </section>
  )
}
