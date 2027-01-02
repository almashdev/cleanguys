"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { Camera, MessageCircle, Phone, X } from "lucide-react"
import { emitTrack } from "@almash/kit/track/emit"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture"
import { HouseIcon } from "@/components/logo"
import type { QuoteFormProps } from "@/components/quote-form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { visitorIds } from "@/features/track/ids"
import { AddressInput } from "@/features/forms/AddressInput"
import { Turnstile } from "@/features/forms/Turnstile"
import { asksFor, QUOTE_ASKS, QUOTE_SERVICES, rangeText, SET_PRICE_NOTE, EXTRA_NOTE, MORE_NOTE, estimateLines, hasExtra, type Details, type Estimate } from "@/lib/quote-options"
import { QUOTE_COPY } from "@/features/client/quote-copy"
import { clearDraft, DRAFT_FIELDS, loadDraft, saveDraft } from "./draft"
import { guestKey, useUploads } from "@almash/kit/uploads"
import { box } from "@/features/uploads/boxes"
import { shrinkPhoto, UNREADABLE } from "./photos-client"

// Three short steps in one form: the work, the property, how to reach you. Every step stays in the page, so nothing typed
// is lost going back and forth; a draft on this device covers a refresh. It posts to /api/quote-request, which saves a lead
// and a quote request; the photos then go behind the visitor with the private token the answer carries, on any page they open.
interface Result { ok: boolean; message: string; field?: string; number?: string; token?: string; inServiceArea?: boolean | null; quote?: { token?: string; total_cents?: number } | null }
interface Pic { id: number; file: File; url: string }
/** The look of the other fields here (components/ui/input). */
const ADDRESS_LOOK = "placeholder:text-muted-foreground border-input w-full min-w-0 rounded-md border bg-transparent px-3 text-lg py-6 h-9 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
const LABELS: Record<string, string> = { name: "your name", contact: "a phone number or an email address", service: "the service you need" }
const STEPS = ["Work", "Property", "Contact"] as const
const HOMES = [["house", "House"], ["townhouse", "Townhouse"], ["condo", "Condo"], ["commercial", "Commercial"]] as const
const tile = "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-input bg-background px-4 py-3 text-lg has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"

interface Snap { services: string[]; property: string; details: Details }
const same = (a: Snap, b: Snap) => JSON.stringify(a) === JSON.stringify(b)

/** The property this page starts from: the last job's, else the page's own. */
const startProperty = (again: QuoteFormProps["again"], page: QuoteFormProps["defaultPropertyType"]) =>
  HOMES.find(([v]) => v === again?.property_type)?.[0] ?? (page === "commercial" ? "commercial" : "house")

export function QuoteFormClient({ defaultPropertyType, defaultService, defaultCity, prizeCode, friend, again, known, phone = "", phoneDisplay = "", standalone, photosMax, from }: QuoteFormProps & { photosMax: number; from: Record<string, string> }) {
  // a link that names the service ("Book it") starts at the questions that set its price
  const [step, setStep] = useState(standalone && defaultService && !again ? 1 : 0)
  const router = useRouter()
  // what was typed that decides if a set price can be booked right away: no extra work, and an address and an email to send it to
  const [typed, setTyped] = useState({ extra: false, ready: false })
  const [snap, setSnap] = useState<Snap>({ services: defaultService ? [defaultService] : [], property: startProperty(again, defaultPropertyType), details: {} })
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [pics, setPics] = useState<Pic[]>([])
  const [picNote, setPicNote] = useState("")
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<Result | null>(null)
  const outbox = useUploads(box("request"))
  const [problems, setProblems] = useState<string[]>([])
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // /quote has only its own h1 above the form, so the headings here sit one level higher
  const Sub = standalone ? "h2" : "h3"
  const started = useRef(false)
  const moving = useRef(false)
  const nextPic = useRef(1)

  const readForm = useCallback((): Snap => {
    const f = new FormData(form.current!)
    const services = f.getAll("services").map(String)
    const v = (k: string) => String(f.get(k) ?? "")
    return { services, property: v("propertyType") || "house", details: Object.fromEntries(asksFor(services).flatMap((k) => (v(k) ? [[k, v(k)]] : []))) }
  }, [])
  const keep = useCallback((at: number) => {
    const el = form.current
    if (!el) return
    const f = new FormData(el)
    const fields = Object.fromEntries(DRAFT_FIELDS.map((k) => [k, String(f.get(k) ?? "")]))
    // what the page filled in by itself must not follow the visitor to another city's or service's page
    const page = [...el.elements].flatMap((i) => (i instanceof HTMLInputElement
      ? i.type === "checkbox" || i.type === "radio" ? (i.checked && i.defaultChecked ? [i.type === "radio" ? i.name : i.value] : []) : i.defaultValue && i.defaultValue === i.value ? [i.name] : []
      : []))
    saveDraft({ step: at, services: f.getAll("services").map(String), fields, page })
  }, [])

  // a draft from before a refresh goes back into the form
  useEffect(() => {
    const el = form.current
    // a reminder's link brings the last job's own answers: an older draft must not replace them
    const d = again ? null : loadDraft()
    if (el && d) {
      el.querySelectorAll<HTMLInputElement>('input[name="services"]').forEach((b) => { b.checked = d.services.includes(b.value) || (b.defaultChecked && d.path !== window.location.pathname) })
      for (const [k, v] of Object.entries(d.fields)) {
        const input = el.elements.namedItem(k)
        if (input instanceof RadioNodeList) input.value = v
        // a prize code from an email link stays in the details beside what was typed before
        else if (input instanceof HTMLTextAreaElement) input.value = input.value && !v.includes(input.value) ? `${input.value}\n${v}`.trim() : v
        else if (input instanceof HTMLInputElement && (v || !input.defaultValue)) input.value = v
      }
      const s = readForm()
      // the draft lives in the browser, so it is only known after the first paint
      queueMicrotask(() => { setSnap(s); if (s.services.length) setStep(d.step) })
    }
  }, [readForm, again])

  // ?ref= from a referral partner's link fills the code, and it is kept for this visit while the client looks around
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("ref") ?? sessionStorage.getItem("cg_ref") ?? ""
      if (!/^[A-Za-z0-9]{6}$/.test(code)) return
      sessionStorage.setItem("cg_ref", code.toUpperCase())
      const box = form.current?.elements.namedItem("ref")
      if (box instanceof HTMLInputElement && !box.value) box.value = code.toUpperCase()
    } catch { /* storage is off: the field stays empty */ }
  }, [])

  // the range for these answers, only when an Admin has filled in the rates
  const ask = JSON.stringify(snap)
  useEffect(() => {
    if (step === 0) return
    const s = JSON.parse(ask) as Snap
    const off = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/quote-estimate", { method: "POST", signal: off.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ services: s.services, details: s.details, property_type: s.property }) })
        setEstimate(((await r.json()) as { estimate: Estimate | null }).estimate)
      } catch { if (!off.signal.aborted) setEstimate(null) }
    }, 250)
    return () => { clearTimeout(t); off.abort() }
  }, [ask, step])

  function onInput() {
    const t = new FormData(form.current!)
    const has = (k: string) => String(t.get(k) ?? "").trim() !== ""
    const now = { extra: hasExtra(String(t.get("message") ?? "")), ready: has("address") && has("city") && has("email") }
    setTyped((old) => (old.extra === now.extra && old.ready === now.ready ? old : now))
    if (!started.current) { started.current = true; emitTrack({ k: "form_started", d: { topic: "quote" } }) }
    const s = readForm()
    setSnap((old) => (same(old, s) ? old : s))
    keep(step)
  }
  function go(to: number) {
    setProblems([])
    moving.current = true
    setTimeout(() => { moving.current = false }, 400)
    setStep(to)
    keep(to)
    emitTrack({ k: "step", d: { step: String(to + 1), topic: "quote" } })
    requestAnimationFrame(() => {
      // on a slow phone the person may be typing in the new step already: the title does not take the cursor away from them
      const on = document.activeElement
      if (on instanceof HTMLElement && on.matches("input:not([type=checkbox],[type=radio]),textarea,select") && on.offsetParent) return
      heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: "center" })
    })
  }

  async function addPics(list: FileList | null) {
    if (!list?.length) return
    setPicNote("")
    const room = photosMax - pics.length
    const notes: string[] = []
    const files = [...list]
    if (files.length > room) notes.push(`You can add up to ${photosMax} photos.`)
    for (const f of files.slice(0, Math.max(room, 0))) {
      const small = await shrinkPhoto(f)
      if (!small) { notes.push(`${f.name} ${UNREADABLE}`); continue }
      const pic = { id: nextPic.current++, file: small, url: URL.createObjectURL(small) }
      setPics((p) => (p.length < photosMax ? [...p, pic] : p))
    }
    setPicNote(notes.join(" "))
  }
  const dropPic = (p: Pic) => { URL.revokeObjectURL(p.url); setPics((all) => all.filter((x) => x.id !== p.id)); setPicNote("") }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // a double press on Next must not press the button of the next step
    if (sending || moving.current) return
    const f = new FormData(e.currentTarget)
    const v = (k: string) => String(f.get(k) ?? "").trim()
    const now = readForm()
    if (step === 0) { if (now.services.length) go(1); else setProblems([`Add ${LABELS.service}.`]); return }
    if (step === 1) { go(2); return }
    const missing: string[] = []
    if (v("name").length < 2) missing.push(LABELS.name)
    if (!v("phone") && !v("email") && !again) missing.push(LABELS.contact)
    if (!now.services.length) missing.push(LABELS.service)
    if (missing.length) { setProblems(missing.map((m) => `Add ${m}.`)); emitTrack({ k: "friction", d: { topic: "quote" } }); return }
    setProblems([])
    setSending(true)
    let r: Result
    try {
      const res = await fetch("/api/quote-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v("name"), phone: v("phone"), email: v("email"), service: now.services[0], services: now.services, details: now.details, access_notes: v("accessNotes"),
          property_type: now.property, address: v("address"), city: v("city"), postal: v("postal"), preferred_date: v("preferredDate"), message: v("message"),
          consent_marketing: f.get("offers") === "on", company_website: v("company_website"), turnstile: v("turnstile"),
          ref: v("ref"), friend: friend?.code, again: again?.token,
          path: window.location.pathname, visitor: visitorIds().vid,
        }),
      })
      r = (await res.json()) as Result
    } catch {
      setProblems(["Nothing was sent. Check your connection and try again, or call us."])
      setSending(false)
      return
    }
    setSending(false)
    if (!r.ok) { setProblems([r.message]); return }
    captureSent("quote"); clearDraft()
    setDone(r)
    emitTrack({ k: "step", d: { step: "sent", topic: "quote" } })
    if (r.quote?.token) router.push(`/q/${r.quote.token}`)
    if (!r.token || !pics.length) return
    // the request is already in; the photos follow behind the visitor
    await outbox.setUser(guestKey("cg"))
    for (const p of pics) outbox.add({ group: `request:${r.token}`, sender: "request", args: { token: r.token }, file: p.file, shrink: false, alone: true })
  }

  if (done) {
    const left = done.token ? outbox.group(`request:${done.token}`) : []
    const refused = left.filter((j) => j.state === "refused")
    const going = left.filter((j) => j.state !== "refused" && j.state !== "done").length
    return (
      <section id="quote" className="py-20 md:py-28 bg-background">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="bg-primary/10 border border-primary/20 rounded-2xl p-6 sm:p-12 text-center" role="status">
            <h2 className="font-heading text-3xl md:text-4xl font-bold text-foreground mb-4">
              {done.quote?.token ? "One step left" : done.quote ? "Your quote is in your email" : done.inServiceArea === false ? "Request saved" : "Thanks for your request"}
            </h2>
            <p className="text-xl text-muted-foreground" data-testid="quote-result">{done.message}</p>
            {done.quote?.token ? <p className="mt-6"><Button asChild size="lg" className="min-h-14 px-8 text-xl font-semibold"><Link href={`/q/${done.quote.token}`}>Pick my day and book</Link></Button></p> : null}
            {done.number ? <p className="mt-4 text-lg text-foreground">Your request number is <strong>{done.number}</strong>.</p> : null}
            {done.token && pics.length ? (
              <p className="mt-4 text-lg text-foreground" data-testid="quote-photos">
                {going ? `Adding your photos, ${going} to go. You can leave this page.` : refused.length ? `${refused.length === 1 ? "One photo was" : `${refused.length} photos were`} not added. ${refused[0]!.error} You can add photos on your request page.` : (pics.length === 1 ? "Your photo is added." : `Your ${pics.length} photos are added.`)}
              </p>
            ) : null}
            {done.token ? <p className="mt-4"><Link className="inline-flex min-h-11 items-center text-lg font-semibold text-primary underline" href={`/my-request/${done.token}`}>See your request</Link></p> : null}
          </div>
        </div>
      </section>
    )
  }

  const asks = asksFor(snap.services)
  return (
    <section id="quote" className={`${standalone ? "py-12 md:py-16" : "py-20 md:py-28"} bg-background`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {standalone ? null : (
          <div className="text-center mb-12">
            <HouseIcon className="h-14 w-auto mx-auto mb-5" variant="teal" />
            <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-foreground mb-6">
              {QUOTE_COPY.title}
            </h2>
            <p className="text-xl md:text-2xl text-muted-foreground">
              Three short steps. We will get back to you within 1 business day.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          <div className="min-w-0 lg:col-span-2">
            {friend ? <p role="note" data-testid="friend-offer" className="mb-6 rounded-lg border border-primary/20 bg-primary/10 p-4 text-lg text-foreground">A friend sent you: {friend.percent}% off your first job with CleanGuys. It comes off your quote by itself.</p> : null}
            <form ref={form} onSubmit={handleSubmit} onInput={onInput} className="space-y-6" noValidate>
              <CaptureForm form="quote" />
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company_website">Company website</label>
                <input type="text" id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
              </div>

              <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-2" aria-label="Progress" data-testid="quote-steps">
                {STEPS.map((s, i) => (
                  <li key={s} aria-current={i === step ? "step" : undefined}>
                    <button type="button" onClick={() => go(i)} disabled={i === step || (i > step && !snap.services.length)} title={i > step && !snap.services.length ? "Choose a service first." : undefined}
                      className={`flex min-h-11 w-full flex-col justify-end gap-2 text-left text-base ${i === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                      <span>{i + 1}. {s}</span>
                      <span aria-hidden="true" className={`h-1.5 w-full rounded-full ${i <= step ? "bg-primary" : "bg-border"}`} />
                    </button>
                  </li>
                ))}
              </ol>
              {/* tabIndex -1: the heading takes the focus when the step changes, so a screen reader hears it */}
              <Sub ref={heading} tabIndex={-1} className="font-heading text-2xl font-bold text-foreground outline-none">
                {["What do you need done?", "Tell us about the property", "How do we reach you?"][step]}
              </Sub>

              <div hidden={step !== 0} className="space-y-6">
                <fieldset>
                  <legend className="mb-4 block text-lg text-muted-foreground">Choose one or more.</legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" id="service">
                    {QUOTE_SERVICES.map((s) => (
                      <label key={s.slug} className={tile}>
                        <input type="checkbox" name="services" value={s.slug} defaultChecked={s.slug === defaultService} className="h-6 w-6 shrink-0 accent-primary" />
                        <span>{s.name}</span>
                        {from[s.slug] ? <span className="ml-auto shrink-0 text-base text-muted-foreground">{from[s.slug]}</span> : null}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <div hidden={step !== 1} className="space-y-6">
                <fieldset>
                  <legend className="text-lg font-medium mb-3 block">Property type</legend>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {HOMES.map(([value, label]) => (
                      <label key={value} className={tile}>
                        <input type="radio" name="propertyType" value={value} defaultChecked={value === startProperty(again, defaultPropertyType)} className="h-5 w-5 shrink-0 accent-primary" />
                        <span className="min-w-0">{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                {QUOTE_ASKS.map((q) => (
                  <fieldset key={q.key} hidden={!asks.includes(q.key)}>
                    <legend className="text-lg font-medium mb-3 block">{q.label} <span className="font-normal text-muted-foreground">(optional)</span></legend>
                    <div className={`grid gap-3 ${q.key === "storeys" ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1 sm:grid-cols-2"}`}>
                      {q.options.map((o) => (
                        <label key={o.value} className={tile}>
                          <input type="radio" name={q.key} value={o.value} className="h-5 w-5 shrink-0 accent-primary" />
                          <span className="min-w-0">{o.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
                <div>
                  <Label htmlFor="address" className="text-lg font-medium mb-2 block">Street address</Label>
                  <AddressInput label="Street address" id="address" defaultValue={again?.address ?? known?.address} autoComplete="address-line1" maxLength={200} className={ADDRESS_LOOK} placeholder="123 Main Street" />
                </div>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="city" className="text-lg font-medium mb-2 block">City</Label>
                    <Input type="text" id="city" name="city" autoComplete="address-level2" defaultValue={again?.city || known?.city || (defaultCity ?? "")} className="text-lg md:text-lg py-6" placeholder="Toronto" />
                  </div>
                  <div>
                    <Label htmlFor="postal" className="text-lg font-medium mb-2 block">Postal code</Label>
                    <Input type="text" id="postal" name="postal" defaultValue={again?.postal} autoComplete="postal-code" className="text-lg md:text-lg py-6" placeholder="M4C 1A1" />
                  </div>
                </div>
                <div>
                  <Label htmlFor="preferredDate" className="text-lg font-medium mb-2 block">Preferred date <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Input type="date" id="preferredDate" name="preferredDate" className="text-lg md:text-lg py-6" />
                </div>
                <div>
                  <p id="photos_label" className="text-lg font-medium mb-1">Photos <span className="font-normal text-muted-foreground">(optional, up to {photosMax})</span></p>
                  <p className="mb-3 text-base text-muted-foreground">A photo of the work helps us price it without a visit.</p>
                  <ul className="flex flex-wrap gap-3" aria-labelledby="photos_label">
                    {pics.map((p, i) => (
                      <li key={p.id} className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element -- a preview of a file on this device */}
                        <img src={p.url} alt={`Photo ${i + 1}`} className="h-24 w-24 rounded-lg border border-border object-cover" />
                        <button type="button" onClick={() => dropPic(p)} aria-label={`Remove photo ${i + 1}`} className="absolute -right-2 -top-2 flex h-11 w-11 items-center justify-center">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-background"><X className="h-4 w-4" aria-hidden="true" /></span>
                        </button>
                      </li>
                    ))}
                    {pics.length < photosMax ? (
                      <li>
                        <label className="flex h-24 w-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-input text-base text-foreground has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50">
                          <Camera className="h-6 w-6 text-primary" aria-hidden="true" />Add photos
                          <input type="file" accept="image/*" multiple className="sr-only" data-testid="quote-photo-input" onChange={(e) => { void addPics(e.target.files); e.target.value = "" }} />
                        </label>
                      </li>
                    ) : null}
                  </ul>
                  {picNote ? <p role="alert" className="mt-2 text-base text-destructive">{picNote}</p> : null}
                </div>
                <div>
                  <Label htmlFor="message" className="text-lg font-medium mb-2 block">Details <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Textarea id="message" name="message" rows={4} maxLength={2000} className="text-lg md:text-lg" placeholder="Anything we should know about the work." defaultValue={prizeCode ? `Prize code ${prizeCode}` : undefined} />
                </div>
                <div>
                  <Label htmlFor="accessNotes" className="text-lg font-medium mb-2 block">Getting in <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Textarea id="accessNotes" name="accessNotes" rows={2} maxLength={500} autoComplete="off" aria-describedby="access_help" className="text-lg md:text-lg" placeholder="Gate code, parking, pets" />
                  <p id="access_help" className="mt-1 text-base text-muted-foreground">Only the crew that does your job sees this. We never put it in an email or a text.</p>
                </div>
              </div>

              <div hidden={step !== 2} className="space-y-6">
                <div>
                  <Label htmlFor="name" className="text-lg font-medium mb-2 block">Full name <span className="text-destructive">*</span></Label>
                  <Input type="text" id="name" name="name" defaultValue={again?.name ?? known?.name} autoComplete="name" className="text-lg md:text-lg py-6" placeholder="Your full name" />
                </div>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="phone" className="text-lg font-medium mb-2 block">Phone number</Label>
                    <Input type="tel" id="phone" name="phone" defaultValue={known?.phone} autoComplete="tel" className="text-lg md:text-lg py-6" placeholder="(416) 555-0123" />
                  </div>
                  <div>
                    <Label htmlFor="email" className="text-lg font-medium mb-2 block">Email address</Label>
                    <Input type="email" id="email" name="email" defaultValue={known?.email} autoComplete="email" className="text-lg md:text-lg py-6" placeholder="you@example.com" />
                    <AppleRelayNote inputId="email" className="text-sm text-muted-foreground" />
                  </div>
                </div>
                <p className="-mt-3 text-base text-muted-foreground">{again ? "Leave these empty and we use the ones we have for you." : "Give us a phone number, an email address, or both."}</p>
                <div>
                  <Label htmlFor="ref" className="text-lg font-medium mb-2 block">Referral code <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Input type="text" id="ref" name="ref" autoComplete="off" maxLength={6} className="text-lg md:text-lg py-6 uppercase placeholder:normal-case sm:max-w-xs" />
                </div>
                <label className="flex min-h-11 items-start gap-3 text-base text-muted-foreground">
                  <input type="checkbox" name="offers" className="mt-1 h-5 w-5 shrink-0 accent-primary" />
                  <span>{QUOTE_COPY.offers}</span>
                </label>
              </div>

              {step > 0 && estimate ? <EstimateBox e={estimate} extra={typed.extra} /> : null}

              {problems.length > 0 && (
                <div role="alert" className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg p-4 text-lg">
                  <p className="font-semibold">{problems.length > 1 ? "A few things are missing:" : "One thing to fix:"}</p>
                  <ul className="mt-1 list-disc pl-6">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}

              {step === 2 ? <Turnstile action="quote" /> : null}
              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                {step > 0 ? <Button type="button" variant="outline" size="lg" onClick={() => go(step - 1)} className="min-h-14 px-8 text-lg">Back</Button> : null}
                <Button type="submit" size="lg" className="min-h-14 flex-1 text-xl font-semibold" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined}>
                  {step < 2 ? "Next" : sending ? "Sending your request" : estimate?.set && typed.ready && !typed.extra ? "Continue to Booking" : "Send My Request"}
                </Button>
              </div>
              {step === 2 ? <p className="text-sm text-muted-foreground">We use your details to prepare your quote. See our <Link href="/privacy" className="underline">privacy policy</Link>.</p> : null}
            </form>
          </div>

          <div className="min-w-0 lg:col-span-1">
            <div className="bg-secondary rounded-2xl p-6 lg:sticky lg:top-28">
              <Sub className="font-heading text-2xl font-bold text-secondary-foreground mb-4">{QUOTE_COPY.callTitle}</Sub>
              <p className="text-lg text-muted-foreground mb-6">{QUOTE_COPY.callBody}</p>
              <a href={`tel:${phone}`} className="flex w-full items-center justify-center gap-3 bg-primary text-primary-foreground rounded-xl px-4 py-5 hover:bg-primary/90 transition-colors min-h-14">
                <Phone className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="text-xl font-bold whitespace-nowrap">{phoneDisplay}</span>
              </a>
              <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-4 text-foreground hover:bg-background/80 transition-colors min-h-14">
                <MessageCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="text-lg font-semibold whitespace-nowrap">WhatsApp Us</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** The range before the request is sent. It appears only for services an Admin has set rates for. */
function EstimateBox({ e, extra }: { e: Estimate; extra: boolean }) {
  if (!e.lines.length) return <p className="rounded-lg bg-secondary p-4 text-lg text-secondary-foreground" data-testid="quote-estimate-ask">Answer {e.needs.map((k) => QUOTE_ASKS.find((q) => q.key === k)!.label.toLowerCase()).join(" and ")} to see a price.</p>
  if (e.set) return (
    <div className="rounded-lg border border-primary/30 bg-primary/10 p-4 text-lg text-foreground" role="status" data-testid="quote-estimate">
      <p>Your price: <strong className="text-xl">{rangeText(e.low_cents, e.high_cents)}</strong> plus HST</p>
      {estimateLines(e).length ? <ul className="mt-2 text-base">{estimateLines(e).map((l) => <li key={l}>{l}</li>)}</ul> : null}
      <p className="mt-2 text-base">{extra ? EXTRA_NOTE : `${SET_PRICE_NOTE}${e.lines.some((l) => l.covers) ? ` ${MORE_NOTE}` : ""}`}</p>
    </div>
  )
  return (
    <div className="rounded-lg border border-primary/30 bg-primary/10 p-4 text-lg text-foreground" role="status" data-testid="quote-estimate">
      <p>Estimate: <strong className="text-xl">{rangeText(e.low_cents, e.high_cents)}</strong> before HST</p>
      {estimateLines(e).length ? <ul className="mt-2 text-base">{estimateLines(e).map((l) => <li key={l}>{l}</li>)}</ul> : null}
      <p className="mt-2 text-base">This is an estimate. Your written quote is the price.{e.later.length ? ` Priced in the written quote only: ${e.later.join(", ")}.` : ""}</p>
    </div>
  )
}
