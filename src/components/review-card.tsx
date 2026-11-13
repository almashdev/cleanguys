import { Star } from "lucide-react"

export interface Review {
  id: string
  author: string
  platform: "Google" | "HomeStars"
  rating: number
  text: string
}

interface ReviewCardProps {
  review: Review
}

export function ReviewCard({ review }: ReviewCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-8">
      {/* Stars */}
      <div className="flex gap-1 mb-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={`h-6 w-6 ${
              i < review.rating
                ? "text-yellow-500 fill-yellow-500"
                : "text-muted-foreground"
            }`}
          />
        ))}
      </div>

      {/* Review Text */}
      <p className="text-lg text-card-foreground leading-relaxed mb-6">
        &ldquo;{review.text}&rdquo;
      </p>

      {/* Author & Platform */}
      <div className="flex items-center justify-between">
        <span className="text-lg font-medium text-foreground">
          {review.author}
        </span>
        <span
          className={`px-3 py-1 rounded-full text-sm font-medium ${
            review.platform === "Google"
              ? "bg-blue-100 text-blue-800"
              : "bg-orange-100 text-orange-800"
          }`}
        >
          {review.platform}
        </span>
      </div>
    </div>
  )
}
