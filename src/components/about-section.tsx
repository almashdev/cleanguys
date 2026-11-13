import Image from "next/image"

const stats = [
  { value: "8+", label: "Years in Business" },
  { value: "2,500+", label: "Properties Served" },
  { value: "20+", label: "Crews Available" },
]

interface AboutSectionProps {
  expanded?: boolean
}

export function AboutSection({ expanded = false }: AboutSectionProps) {
  const Heading = expanded ? "h1" : "h2"
  return (
    <section id="about" className="py-20 md:py-28 bg-secondary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Text Content */}
          <div className={expanded ? "" : "order-1 lg:order-1"}>
            <Heading className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-secondary-foreground mb-8">
              About CleanGuys
            </Heading>
            <p className="text-xl md:text-2xl text-muted-foreground leading-relaxed mb-6">
              CleanGuys was founded in 2018 with one goal: deliver reliable
              exterior property services that Toronto homeowners and businesses
              can count on.
            </p>
            <p className="text-xl text-muted-foreground leading-relaxed mb-6">
              What started with a commitment to quality has grown into a
              full-service exterior maintenance company serving hundreds of
              properties across the Greater Toronto Area.
            </p>
            {expanded && (
              <>
                <p className="text-xl text-muted-foreground leading-relaxed mb-6">
                  Our team takes pride in every job, treating each property as if
                  it were our own. We believe in honest communication, reliable
                  scheduling, and results you can see.
                </p>
                <p className="text-xl text-muted-foreground leading-relaxed mb-6">
                  From small residential projects to large commercial contracts,
                  CleanGuys has the experience and equipment to handle it all
                  professionally and efficiently.
                </p>
              </>
            )}
            <p className="text-xl text-muted-foreground leading-relaxed">
              We handle everything outside: windows, gutters, driveways,
              pressure washing, landscaping, and snow removal, so you don&apos;t
              have to.
            </p>

            {/* Stats */}
            <div className="mt-12 grid grid-cols-3 gap-8">
              {stats.map((stat) => (
                <div key={stat.label} className="text-center">
                  <div className="font-heading text-4xl md:text-5xl font-bold text-primary mb-2">
                    {stat.value}
                  </div>
                  <div className="text-lg text-muted-foreground">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Image */}
          <div
            className={`relative aspect-[4/3] rounded-2xl overflow-hidden ${
              expanded ? "" : "order-2 lg:order-2"
            }`}
          >
            <Image
              src="/images/team-work.jpg"
              alt="CleanGuys team at work"
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
