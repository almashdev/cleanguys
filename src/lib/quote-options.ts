// The services offered in the quote form, by the slug the database knows (app.service), with the questions each one asks
// (app.service.asks, migration 0123). A unit test holds both equal to the migrations, so the form never offers a
// service the database refuses or asks a question it would drop.
export type Ask = 'storeys' | 'property' | 'yard' | 'driveway' | 'load';
export const QUOTE_SERVICES: ReadonlyArray<{ slug: string; name: string; asks: readonly Ask[] }> = [
  { slug: 'window-cleaning', name: 'Window Cleaning', asks: ['storeys', 'property'] },
  { slug: 'gutter-cleaning', name: 'Gutter Cleaning', asks: ['storeys', 'property'] },
  { slug: 'pressure-washing', name: 'Pressure Washing', asks: ['property'] },
  { slug: 'driveway-sealing', name: 'Driveway Sealing', asks: ['driveway'] },
  { slug: 'landscaping', name: 'Landscaping', asks: ['yard'] },
  { slug: 'snow-removal', name: 'Snow Removal', asks: ['driveway'] },
  { slug: 'junk-removal', name: 'Junk Removal', asks: ['load'] },
  { slug: 'leaf-cleanup', name: 'Leaf Cleanup', asks: ['yard'] },
  { slug: 'spring-cleanup', name: 'Spring Cleanup', asks: ['yard'] }
];
export type Details = Partial<Record<Ask, string>>;
/** Each question and its answers, in the order they are asked. The values are the ones app.quote_details keeps. */
export const QUOTE_ASKS: ReadonlyArray<{ key: Ask; label: string; options: ReadonlyArray<{ value: string; label: string }> }> = [
  { key: 'storeys', label: 'Storeys', options: [{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4 or more' }] },
  { key: 'property', label: 'Size of the building', options: [{ value: 'small', label: 'Under 1,500 sq ft' }, { value: 'medium', label: '1,500 to 2,500 sq ft' }, { value: 'large', label: '2,500 to 4,000 sq ft' }, { value: 'xlarge', label: 'Over 4,000 sq ft' }] },
  { key: 'yard', label: 'Size of the yard', options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }, { value: 'xlarge', label: 'Half an acre or more' }] },
  { key: 'driveway', label: 'Size of the driveway', options: [{ value: 'small', label: '1 car' }, { value: 'medium', label: '2 cars' }, { value: 'large', label: '3 or 4 cars' }, { value: 'xlarge', label: '5 cars or more' }] },
  { key: 'load', label: 'How much to take away', options: [{ value: 'small', label: 'One or two items' }, { value: 'medium', label: 'A quarter truck' }, { value: 'large', label: 'Half a truck' }, { value: 'xlarge', label: 'A full truck or more' }] }
];
export const asksFor = (slugs: readonly string[]): Ask[] => QUOTE_ASKS.map((q) => q.key).filter((k) => QUOTE_SERVICES.some((s) => slugs.includes(s.slug) && s.asks.includes(k)));
/** The answers in words, for the pages that show a request. */
export const detailLines = (d: Details | null | undefined): Array<{ key: Ask; label: string; value: string }> =>
  QUOTE_ASKS.flatMap((q) => { const o = q.options.find((x) => x.value === d?.[q.key]); return o ? [{ key: q.key, label: q.label, value: o.label }] : []; });

export interface Estimate { lines: Array<{ service: string; low_cents: number; high_cents: number; /** what the price is for: "outside only" (0217) */ covers?: string }>; low_cents: number; high_cents: number; needs: Ask[]; later: string[]; /** every service has a set price: low is high, and it is the quote (0210) */ set?: boolean }
/** What a set price needs to be booked right away; without one of them it is an ordinary request. */
export const SET_PRICE_NOTE = 'For an address in our area and with your email, you pick your day and sign on the next page. Nothing is booked until you sign.';
/** Extra work in the details is not in the set price. */
export const EXTRA_NOTE = 'You wrote extra details, so we check the price first and send your quote by email.';
export const hasExtra = (message: string): boolean => message.replace(/prize code CG[A-Z0-9]{6}/gi, '').trim() !== '';
export const rangeText = (low: number, high: number): string => { const d = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`; return low === high ? d(low) : `${d(low)} to ${d(high)}`; };
/** A price that covers only part of a service: how to ask for the rest. */
export const MORE_NOTE = 'Want more than that? Write it in the details and we send you a quote.';
/** The price of each service, when there is more than one or a price says what it covers. */
export const estimateLines = (e: Estimate): string[] =>
  e.lines.length > 1 || e.lines.some((l) => l.covers) ? e.lines.map((l) => `${l.service}${l.covers ? ` (${l.covers})` : ''}: ${rangeText(l.low_cents, l.high_cents)}`) : [];
/** "From $150" for each service with a set price, by slug (the catalogue's kinds). */
export const fromPrices = (kinds: ReadonlyArray<{ code: string; from_cents: number | null; covers?: string | null }> | undefined): Record<string, string> =>
  Object.fromEntries((kinds ?? []).flatMap((k) => (k.from_cents === null ? [] : [[k.code, `From ${rangeText(k.from_cents, k.from_cents)}${k.covers ? ` (${k.covers})` : ''}`]])));
/** A page about a home, or about a business or a whole building. */
export const isHome = (property: string): boolean => ['residential', 'house', 'townhouse', 'condo'].includes(property);
