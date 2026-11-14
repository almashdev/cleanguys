import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"

const commercialClients = [
  "Burger's Priest",
  "Loblaws",
  "Green Press",
  "Domino's Pizza",
  "Porthouse",
  "Buffalo Wild Wings",
  "Walmart",
  "Subway",
]

const commercialServices = [
  "Window Cleaning",
  "Pressure Washing",
  "Gutter Cleaning",
  "Snow Removal",
  "Landscaping",
  "Junk Removal",
]

interface CommercialSectionProps {
  expanded?: boolean
}

export function CommercialSection({ expanded = false }: CommercialSectionProps) {
  const Heading = expanded ? "h1" : "h2"
  const Sub = expanded ? "h2" : "h3"
  return (
    <section id="commercial" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Text Content */}
          <div>
            <Heading className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-8">
              Commercial Property Services
            </Heading>
            <p className="text-xl md:text-2xl text-muted-foreground leading-relaxed mb-8">
              CleanGuys serves commercial clients across the GTA, including
              restaurants, retail locations, office buildings, and multi-unit
              properties. Our team delivers consistent, professional results
              that keep your business looking sharp.
            </p>

            {expanded && (
              <div className="mb-8">
                <p className="text-xl text-muted-foreground leading-relaxed mb-6">
                  We understand that commercial properties have unique needs.
                  That&apos;s why we offer flexible scheduling, professional
                  invoicing, and the ability to service multiple locations
                  efficiently.
                </p>
              </div>
            )}

            {/* Services List */}
            <div className="mb-8">
              <Sub className="font-heading text-xl font-semibold text-foreground mb-4">
                Services for Commercial:
              </Sub>
              <div className="flex flex-wrap gap-3">
                {commercialServices.map((service) => (
                  <span
                    key={service}
                    className="bg-secondary text-secondary-foreground px-4 py-2 rounded-full text-lg font-medium"
                  >
                    {service}
                  </span>
                ))}
              </div>
            </div>

            {/* CTA */}
            <Button asChild size="lg" className="h-auto max-w-full whitespace-normal text-center text-xl font-semibold px-8 py-6 min-h-14">
              <Link href={expanded ? "/quote?type=commercial" : "#quote"}>
                Request a Commercial Quote
              </Link>
            </Button>
          </div>

          {/* Image */}
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden">
            <Image
              src="/images/commercial-building.jpg"
              alt="Commercial building exterior maintained by CleanGuys"
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </div>
        </div>

        {/* Client Logos */}
        <div className="mt-16 pt-16 border-t border-border">
          <Sub className="font-heading text-2xl font-semibold text-foreground text-center mb-8">
            Trusted by Leading Businesses
          </Sub>
          <div className="flex flex-wrap justify-center items-center gap-x-6 sm:gap-x-10 md:gap-x-12 gap-y-4 sm:gap-y-6">
            {commercialClients.map((client) => (
              <span
                key={client}
                className="text-xl text-muted-foreground font-medium"
              >
                {client}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
