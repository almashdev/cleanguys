import { QuoteFormClient } from "@/features/quote/QuoteFormClient"
import { facts, phoneDisplay as display } from "@/server/facts"

// The one quote request form (home, /quote, service, city and place pages). The phone number and the photo limit are
// settings, read here; the form itself is src/features/quote/QuoteFormClient.tsx.
export interface QuoteFormProps {
  defaultPropertyType?: "residential" | "commercial"
  defaultService?: string
  defaultCity?: string
  /** a prize game code (from the code email link): put in the details for staff */
  prizeCode?: string
  phone?: string
  phoneDisplay?: string
  /** the page has its own heading (/quote): the form shows no second one */
  standalone?: boolean
}
export async function QuoteForm(p: QuoteFormProps) {
  const f = await facts()
  return <QuoteFormClient {...p} phone={p.phone ?? f.support_phone} phoneDisplay={p.phoneDisplay ?? display(f.support_phone)} photosMax={f.quote_photos_max} />
}
