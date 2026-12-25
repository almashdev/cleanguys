import type { Metadata } from "next"
import { Crumbs } from "@/components/crumbs"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { ServiceGrid } from "@/components/service-grid"

export const metadata: Metadata = pageMeta(SITE, PAGES.services)

export default function ServicesPage() {
  return (
    <div className="pt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><Crumbs trail={[["Services"]]} path="/services" /></div>
      <ServiceGrid showCTA={true} headingAs="h1" quoteHref="/quote" />
    </div>
  )
}
