import type { Metadata } from "next"
import { Crumbs } from "@/components/crumbs"
import { pageMeta } from "@/lib/meta"
import { PAGES } from "@/lib/pages"
import { SITE } from "@/lib/site"
import { TrustBar } from "@/components/trust-bar"
import { QuoteForm } from "@/components/quote-form"
import { QUOTE_COPY } from "@/features/client/quote-copy"
import { QUOTE_SERVICES } from "@/lib/quote-options"
import { server } from "@/lib/db"
import { clientUser } from "@/server/client"
import type { Account } from "@/features/client/labels"

export const metadata: Metadata = pageMeta(SITE, PAGES.quote)

// ?code= from a prize game email: the code goes in the details, so staff see it on the request
// ?friend= from a client's own link: the percent off, never whose link it is. ?again= from a seasonal reminder: the
// service and address of the last job. ?service= picks a service.
interface Again { service: string; name: string; address: string; city: string; postal: string; property_type: string }
export default async function QuotePage({ searchParams }: { searchParams: Promise<{ code?: string; friend?: string; again?: string; service?: string }> }) {
  const { code, friend, again, service } = await searchParams
  const offer = typeof friend === "string" && /^[A-Za-z0-9]{8}$/.test(friend) ? await server<{ percent: number } | null>("refer_offer", { code: friend }).catch(() => null) : null
  const last = typeof again === "string" && /^[0-9a-f-]{36}$/.test(again) ? await server<Again | null>("again_prefill", { token: again }).catch(() => null) : null
  // a signed-in client does not type again what we know
  const mail = last ? null : await clientUser().then((u) => (u && u.email === u.shown ? u.email : null), () => null)
  const me = mail ? (await server<Account>("client_account", { email: mail }).catch(() => null))?.customer : null
  const known = mail ? { email: mail, name: me?.name ?? "", phone: me?.phone ?? "", address: me?.address ?? "", city: me?.city ?? "" } : undefined
  const picked = QUOTE_SERVICES.find((s) => s.slug === (last?.service ?? service))?.slug
  const prize = typeof code === "string" && /^CG[A-Za-z0-9]{6}$/.test(code) ? code : undefined
  return (
    <>
      {/* Hero */}
      <section className="pt-32 pb-8 md:pt-40 md:pb-12 bg-secondary">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Crumbs trail={[["Get a quote"]]} path="/quote" />
          <div className="text-center mt-6">
            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-secondary-foreground">
              {QUOTE_COPY.title}
            </h1>
            <p className="mt-6 text-xl md:text-2xl text-muted-foreground max-w-3xl mx-auto">
              {QUOTE_COPY.intro}
            </p>
          </div>
        </div>
      </section>

      {/* Trust Bar */}
      <TrustBar />

      {/* Quote Form */}
      <QuoteForm standalone prizeCode={prize} defaultService={picked} friend={offer ? { code: friend!, percent: offer.percent } : undefined} known={known} again={last ? { ...last, token: again! } : undefined} />
    </>
  )
}
