import type { Metadata } from "next"
import { ServiceGrid } from "@/components/service-grid"

export const metadata: Metadata = {
  title: "Our Services | CleanGuys",
  description:
    "Professional exterior property services in Toronto and the GTA. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, and snow removal.",
  alternates: {
    canonical: "https://cleanguys.ca/services",
  },
  openGraph: {
    title: "Our Services | CleanGuys",
    description:
      "Professional exterior property services in Toronto and the GTA. Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, and snow removal.",
    url: "https://cleanguys.ca/services",
  },
}

export default function ServicesPage() {
  return (
    <div className="pt-20">
      <ServiceGrid showCTA={true} headingAs="h1" />
    </div>
  )
}
