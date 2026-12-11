import { ShieldCheck, MapPin, Building2, Clock } from "lucide-react"
import { HouseIcon } from "@/components/logo"
import { WHY } from "@/features/site-pages/copy"

const features = [
  {
    icon: ShieldCheck,
    title: WHY.items[0].title,
    description: WHY.items[0].description,
  },
  {
    icon: MapPin,
    title: WHY.items[1].title,
    description: WHY.items[1].description,
  },
  {
    icon: Building2,
    title: WHY.items[2].title,
    description: WHY.items[2].description,
  },
  {
    icon: Clock,
    title: WHY.items[3].title,
    description: WHY.items[3].description,
  },
]

export function WhyCleanGuys() {
  return (
    <section id="why-cleanguys" className="py-20 md:py-28 bg-secondary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <HouseIcon className="h-16 w-auto mx-auto mb-6" variant="teal" />
          <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-secondary-foreground mb-6">
            {WHY.title}
          </h2>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, index) => (
            <div
              key={index}
              className="text-center p-8 bg-background rounded-xl shadow-sm"
            >
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
                <feature.icon className="h-8 w-8 text-primary" />
              </div>
              <h3 className="font-heading text-xl font-semibold text-foreground mb-3">
                {feature.title}
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
