"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { Phone, MessageCircle } from "lucide-react"
import { emitTrack } from "@almash/kit/track/emit"
import { HouseIcon } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { visitorIds } from "@/features/track/ids"
import { Turnstile } from "@/features/forms/Turnstile"
import { QUOTE_SERVICES } from "@/lib/quote-options"
import { QUOTE_COPY } from "@/features/client/quote-copy"

// The one quote request form (home, /quote, service, city and place pages). It posts to this site's own
// /api/quote-request, which saves a lead and a quote request. A form that cannot send lists what is missing beside
// the button and keeps what was typed.
interface QuoteFormProps {
  defaultPropertyType?: "residential" | "commercial"
  defaultService?: string
  defaultCity?: string
  /** a prize game code (from the code email link): put in the details for staff */
  prizeCode?: string
  /** a client's own link was used: their friend gets this percent off a first job */
  friend?: { code: string; percent: number }
  /** from a seasonal reminder: the last job's service and address (the email and phone stay on the server) */
  again?: { token: string; name: string; address: string; city: string; postal: string; property_type: string }
  phone?: string
  phoneDisplay?: string
  standalone?: boolean
}
interface Result { ok: boolean; message: string; field?: string; number?: string; token?: string; inServiceArea?: boolean | null }

const LABELS: Record<string, string> = { name: "your name", contact: "a phone number or an email address", service: "the service you need" }

export function QuoteForm({ defaultPropertyType, defaultService, defaultCity, prizeCode, friend, again, phone = "+16475753377", phoneDisplay = "(647) 575-3377" }: QuoteFormProps) {
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<Result | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const started = useRef(false)
  const refCode = useRef<HTMLInputElement>(null)
  // ?ref= from a referral partner's link fills the code, and it is kept for this visit while the client looks around
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("ref") ?? sessionStorage.getItem("cg_ref") ?? ""
      if (!/^[A-Za-z0-9]{6}$/.test(code)) return
      sessionStorage.setItem("cg_ref", code.toUpperCase())
      if (refCode.current && !refCode.current.value) refCode.current.value = code.toUpperCase()
    } catch { /* storage is off: the field stays empty */ }
  }, [])

  function onFirstInput() {
    if (started.current) return
    started.current = true
    emitTrack({ k: "form_started", d: { topic: "quote" } })
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const v = (k: string) => String(f.get(k) ?? "").trim()
    const missing: string[] = []
    if (v("name").length < 2) missing.push(LABELS.name)
    if (!v("phone") && !v("email") && !again) missing.push(LABELS.contact)
    if (!v("service")) missing.push(LABELS.service)
    if (missing.length) { setProblems(missing.map((m) => `Add ${m}.`)); emitTrack({ k: "friction", d: { topic: "quote" } }); return }
    setProblems([])
    setSending(true)
    try {
      const res = await fetch("/api/quote-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v("name"), phone: v("phone"), email: v("email"), service: v("service"),
          property_type: v("propertyType") === "commercial" ? "commercial" : again && again.property_type !== "commercial" ? again.property_type : "house",
          address: v("address"), city: v("city"), postal: v("postal"), preferred_date: v("preferredDate"), message: v("message"),
          consent_marketing: f.get("offers") === "on", company_website: v("company_website"), turnstile: v("turnstile"),
          ref: v("ref"), friend: friend?.code, again: again?.token,
          path: window.location.pathname, visitor: visitorIds().vid,
        }),
      })
      const r = (await res.json()) as Result
      if (r.ok) { setDone(r); emitTrack({ k: "step", d: { step: "sent", topic: "quote" } }) }
      else setProblems([r.message])
    } catch {
      setProblems(["Nothing was sent. Check your connection and try again, or call us."])
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <section id="quote" className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="bg-primary/10 border border-primary/20 rounded-2xl p-12 text-center" role="status">
            <h2 className="font-heading text-3xl md:text-4xl font-bold text-foreground mb-4">
              {done.inServiceArea === false ? "Request saved" : "Thanks for your request"}
            </h2>
            <p className="text-xl text-muted-foreground" data-testid="quote-result">{done.message}</p>
            {done.number ? <p className="mt-4 text-lg text-foreground">Your request number is <strong>{done.number}</strong>.</p> : null}
            {done.token ? <p className="mt-4"><Link className="text-lg font-semibold text-primary underline" href={`/my-request/${done.token}`}>See your request</Link></p> : null}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section id="quote" className="py-20 md:py-28 bg-background">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <HouseIcon className="h-14 w-auto mx-auto mb-5" variant="teal" />
          <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
            Get Your Free Estimate
          </h2>
          <p className="text-xl md:text-2xl text-muted-foreground">
            Fill out the form and we will get back to you within 1 business day.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          <div className="lg:col-span-2">
            {friend ? <p role="note" data-testid="friend-offer" className="mb-6 rounded-lg border border-primary/20 bg-primary/10 p-4 text-lg text-foreground">A friend sent you: {friend.percent}% off your first job with CleanGuys. It comes off your quote by itself.</p> : null}
            <form onSubmit={handleSubmit} onInput={onFirstInput} className="space-y-6" noValidate>
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company_website">Company website</label>
                <input type="text" id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
              </div>

              <div>
                <Label htmlFor="name" className="text-lg font-medium mb-2 block">Full name <span className="text-destructive">*</span></Label>
                <Input type="text" id="name" name="name" defaultValue={again?.name} autoComplete="name" className="text-lg py-6" placeholder="Your full name" />
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <Label htmlFor="phone" className="text-lg font-medium mb-2 block">Phone number</Label>
                  <Input type="tel" id="phone" name="phone" autoComplete="tel" className="text-lg py-6" placeholder="(416) 555-0123" />
                </div>
                <div>
                  <Label htmlFor="email" className="text-lg font-medium mb-2 block">Email address</Label>
                  <Input type="email" id="email" name="email" autoComplete="email" className="text-lg py-6" placeholder="you@example.com" />
                  <AppleRelayNote inputId="email" className="text-sm text-muted-foreground" />
                </div>
              </div>
              <p className="-mt-3 text-base text-muted-foreground">{again ? "Leave these empty and we use the ones we have for you." : "Give us a phone number, an email address, or both."}</p>

              <fieldset>
                <legend className="text-lg font-medium mb-4 block">Property type</legend>
                <div className="flex gap-6">
                  <label className="flex items-center gap-3 cursor-pointer min-h-12">
                    <input type="radio" name="propertyType" value="residential" defaultChecked={defaultPropertyType !== "commercial" && again?.property_type !== "commercial"} className="w-6 h-6 text-primary" />
                    <span className="text-lg">Residential</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer min-h-12">
                    <input type="radio" name="propertyType" value="commercial" defaultChecked={defaultPropertyType === "commercial" || again?.property_type === "commercial"} className="w-6 h-6 text-primary" />
                    <span className="text-lg">Commercial</span>
                  </label>
                </div>
              </fieldset>

              <div>
                <Label htmlFor="service" className="text-lg font-medium mb-2 block">Service needed <span className="text-destructive">*</span></Label>
                <select id="service" name="service" defaultValue={defaultService ?? ""} className="w-full rounded-md border border-input bg-background px-3 py-4 text-lg">
                  <option value="">Select a service</option>
                  {QUOTE_SERVICES.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                </select>
              </div>

              <div>
                <Label htmlFor="address" className="text-lg font-medium mb-2 block">Street address</Label>
                <Input type="text" id="address" name="address" defaultValue={again?.address} autoComplete="address-line1" className="text-lg py-6" placeholder="123 Main Street" />
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <Label htmlFor="city" className="text-lg font-medium mb-2 block">City</Label>
                  <Input type="text" id="city" name="city" autoComplete="address-level2" defaultValue={again?.city || (defaultCity ?? "")} className="text-lg py-6" placeholder="Toronto" />
                </div>
                <div>
                  <Label htmlFor="postal" className="text-lg font-medium mb-2 block">Postal code</Label>
                  <Input type="text" id="postal" name="postal" defaultValue={again?.postal} autoComplete="postal-code" className="text-lg py-6" placeholder="M4C 1A1" />
                </div>
              </div>

              <div>
                <Label htmlFor="preferredDate" className="text-lg font-medium mb-2 block">Preferred date</Label>
                <Input type="date" id="preferredDate" name="preferredDate" className="text-lg py-6" />
              </div>

              <div>
                <Label htmlFor="message" className="text-lg font-medium mb-2 block">Details</Label>
                <Textarea id="message" name="message" rows={4} maxLength={2000} className="text-lg" placeholder="Tell us about the property and what you need." defaultValue={prizeCode ? `Prize code ${prizeCode}` : undefined} />
              </div>

              <div>
                <Label htmlFor="ref" className="text-lg font-medium mb-2 block">Referral code (optional)</Label>
                <Input ref={refCode} type="text" id="ref" name="ref" autoComplete="off" maxLength={6} className="text-lg py-6 uppercase sm:max-w-xs" />
              </div>

              <label className="flex items-start gap-3 text-base text-muted-foreground">
                <input type="checkbox" name="offers" className="mt-1 h-5 w-5" />
                <span>{QUOTE_COPY.offers}</span>
              </label>

              {problems.length > 0 && (
                <div role="alert" className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg p-4 text-lg">
                  <p className="font-semibold">{problems.length > 1 ? "A few things are missing:" : "One thing to fix:"}</p>
                  <ul className="mt-1 list-disc pl-6">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}

              <Turnstile action="quote" />
              <Button type="submit" size="lg" className="w-full text-xl font-semibold py-7 min-h-16" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined}>
                {sending ? "Sending your request" : "Send My Request"}
              </Button>
              <p className="text-sm text-muted-foreground">We use your details to prepare your quote. See our <Link href="/privacy" className="underline">privacy policy</Link>.</p>
            </form>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-secondary rounded-2xl p-8 lg:sticky lg:top-28">
              <h3 className="font-heading text-2xl font-bold text-secondary-foreground mb-4">{QUOTE_COPY.callTitle}</h3>
              <p className="text-lg text-muted-foreground mb-6">{QUOTE_COPY.callBody}</p>
              <a href={`tel:${phone}`} className="flex w-full items-center justify-center gap-4 bg-primary text-primary-foreground rounded-xl p-6 hover:bg-primary/90 transition-colors min-h-14">
                <Phone className="h-7 w-7" aria-hidden="true" />
                <span className="text-2xl font-bold whitespace-nowrap">{phoneDisplay}</span>
              </a>
              <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-4 bg-secondary text-secondary-foreground rounded-xl p-5 hover:bg-secondary/80 transition-colors min-h-14 mt-3">
                <MessageCircle className="h-6 w-6" aria-hidden="true" />
                <span className="text-xl font-semibold whitespace-nowrap">WhatsApp Us</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
