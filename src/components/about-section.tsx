import Image from "next/image"
import { ABOUT } from "@/features/site-pages/copy"

const stats = ABOUT.stats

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
              {ABOUT.title}
            </Heading>
            <p className="text-xl md:text-2xl text-muted-foreground leading-relaxed mb-6">{ABOUT.p1}</p>
            <p className="text-xl text-muted-foreground leading-relaxed mb-6">{ABOUT.p2}</p>
            {expanded && (
              <>
                {ABOUT.more.map((t) => <p key={t} className="text-xl text-muted-foreground leading-relaxed mb-6">{t}</p>)}
              </>
            )}
            <p className="text-xl text-muted-foreground leading-relaxed">{ABOUT.p3}</p>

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
              src={ABOUT.image}
              alt={ABOUT.imageAlt}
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
