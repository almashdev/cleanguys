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
          {/* Decorative hearts matching the logo heart */}
          <div className="flex items-center justify-center gap-3 mb-6">
            {[14, 20, 28, 20, 14].map((size, i) => (
              <svg
                key={i}
                width={size}
                height={size}
                viewBox="0 0 100 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{ opacity: i === 2 ? 1 : 0.5 }}
              >
                <path
                  d="M50 90 C50 90 10 65 10 38 C10 22 22 14 34 22 C39 25 50 38 50 38 C50 38 61 25 66 22 C78 14 90 22 90 38 C90 65 50 90 50 90 Z"
                  fill="#009B9B"
                />
              </svg>
            ))}
          </div>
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
            href="https://share.google/MNoKjlMScrmjVYKdS"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-lg font-medium text-primary hover:text-primary/80 transition-colors min-h-12"
          >
            <span>See All Google Reviews</span>
            <ExternalLink className="h-5 w-5" />
          </a>
          <span className="hidden sm:block text-muted-foreground">|</span>
          <a
            href="https://www.homestars.com/profile/2919076-the-clean-guys"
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
