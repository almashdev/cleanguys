import Link from "next/link"
import { locations } from "@/lib/locations"

export function ServiceAreas() {
  return (
    <section id="service-areas" className="py-20 md:py-28 bg-secondary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-12">
          <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-secondary-foreground mb-6">
            Proudly Serving Toronto and the GTA
          </h2>
        </div>

        {/* Location Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {locations.map((location) => (
            <Link
              key={location.slug}
              href={`/locations/${location.slug}`}
              className="bg-background text-center py-4 px-3 sm:px-6 rounded-lg text-base sm:text-lg font-medium text-foreground hover:bg-primary hover:text-primary-foreground transition-colors min-h-14 flex items-center justify-center"
            >
              {location.city}
            </Link>
          ))}
        </div>

        {/* Additional Note */}
        <p className="mt-10 text-center text-xl text-muted-foreground">
          Don&apos;t see your area? Call us — we likely cover it.
        </p>
      </div>
    </section>
  )
}
