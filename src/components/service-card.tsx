import Link from "next/link"
import { ArrowRight } from "lucide-react"
import type { Service } from "@/lib/services"

interface ServiceCardProps {
  service: Service
  compact?: boolean
  headingLevel?: "h2" | "h3"
}

export function ServiceCard({ service, compact = false, headingLevel: Title = "h3" }: ServiceCardProps) {
  const IconComponent = service.icon

  if (compact) {
    return (
      <Link
        href={`/services/${service.slug}`}
        className="group block p-6 bg-card border border-border rounded-lg hover:border-primary hover:shadow-lg transition-all duration-300 min-h-12"
      >
        <div className="flex items-center gap-4">
          <div className="flex-shrink-0 w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center group-hover:bg-primary/20 transition-colors">
            <IconComponent className="h-6 w-6 text-primary" />
          </div>
          <div>
            <Title className="font-heading text-xl font-semibold text-card-foreground group-hover:text-primary transition-colors">
              {service.name}
            </Title>
          </div>
          <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
        </div>
      </Link>
    )
  }

  return (
    <Link
      href={`/services/${service.slug}`}
      className="group block p-8 bg-card border-2 border-border rounded-xl hover:border-primary hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
    >
      <div className="flex flex-col h-full">
        {/* Icon */}
        <div className="w-16 h-16 bg-primary/10 rounded-xl flex items-center justify-center group-hover:bg-primary/20 transition-colors mb-6">
          <IconComponent className="h-8 w-8 text-primary" />
        </div>

        {/* Content */}
        <Title className="font-heading text-2xl font-semibold text-card-foreground group-hover:text-primary transition-colors mb-4">
          {service.name}
        </Title>
        <p className="text-lg text-muted-foreground leading-relaxed mb-6 flex-grow">
          {service.description}
        </p>

        {/* Link */}
        <div className="flex items-center gap-2 text-primary font-medium text-lg">
          <span>Learn More</span>
          <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </Link>
  )
}
