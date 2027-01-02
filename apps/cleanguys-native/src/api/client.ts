// The client slice's API wrappers (routes: src/features/mobile/slices/client.ts in the site). Pure TypeScript on top of
// api.call, so node --test runs them with a fake call. The server answers the same data the website's pages read.
import type { NoticePage, NoticeSave } from './notices';
import { isoDay } from '@almash/kit/time';
import type { Answer, Api } from '../api';
import type { ClientRewards } from './rewards';
import { clock } from '../ui/month.ts';

type Call = Api['call'];
const e = encodeURIComponent;

export interface Labels { job: Record<string, string>; quote: Record<string, string>; invoice: Record<string, string>; steps: string[] }
/** One open amount: the title, what it is, the amount and its due day. how says what to do instead of a Pay button (0168). */
export interface Owed { key: string; kind: 'quote' | 'invoice'; token: string; job_id: string | null; title: string; note?: string; cents: number; dueOn?: string | null; overdue?: boolean; href?: string | null; how?: string | null }
export interface Account {
  owed: Owed[];
  customer: { name: string | null; phone: string | null; address: string | null; city: string | null; texts_on?: boolean; birthday?: string | null } | null;
  rewards?: ClientRewards | null;
  quotes: Array<{ number: string; status: string; token: string; service: string; total_cents: number; expires_at: string | null; open: boolean; created_at: string }>;
  requests: Array<{ number: string; service: string; created_at: string }>;
  jobs: Array<{ id: string; job_number: string; status: string; service: string; date: string | null; preferred_date: string | null; total_cents: number }>;
  invoices: Array<{ id: string; number: string; status: string; token: string; amount_cents: number; due_date: string | null; paid_at: string | null; job_number: string | null }>;
  documents: Array<{ id: string; kind: string; subject: string; created_at: string }>;
  updates: Array<{ label: string; at: string; number: string | null }>;
  series?: Array<{ id: string; number: string; service: string; every_weeks: number; next_on: string; until_on: string | null; status: string; total_cents: number;
    billing?: { bill: 'visit' | 'month'; status: string; next_on: string | null; card: { id: string; brand: string | null; last4: string | null } | null } | null }>;
  labels: Labels;
}
export interface JobView {
  owed: Owed[]; refunds: Array<{ cents: number; done: boolean; at: string }>;
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null;
  preferred_date: string | null; crew: string | null; cancel_reason: string | null; alt_contact: { name: string | null; phone: string | null }; ics_url: string | null; tip_token: string | null; tipped_cents: number;
  lines: Array<{ label: string; quantity: number; total_cents: number }>; photos: Array<{ id: string; type: string; url: string }>;
  messages: Array<{ id: string; from: string; body: string; at: string }>;
  proposal?: { id: string; new_date: string; note: string | null; ends_at: string } | null;
  changes: Array<{ kind: string; new_date: string | null; hours: number | null; status: string; answer: string | null; created_at: string }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number | null; invoices: Array<{ number: string; amount_cents: number; status: string; token: string }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }> };
  more?: JobMore | null; my_rating: { stars: number; note: string | null } | null; can_rate: boolean; review_url: string | null;
  cancel: { fee_cents: number; fee_pct: number; refund_cents: number; paid_cents: number; hours_left: number | null }; added_hour_cents: number; can_change: boolean; updates: Array<{ label: string; at: string }>; labels: Labels;
}
/** What a client can do once a job is done: book it again, report a problem, and what became of a report. */
export interface JobMore { id: string; service: string; can_again: boolean; redo_of: string | null; report_until: string | null; running?: boolean; photos_max: number;
  problems: Array<{ id: string; kind: string; body: string; photos: number; status: 'open' | 'closed'; answer: string | null; created_at: string; visit: { id: string; date: string | null; start: string | null; end: string | null; status: string } | null }> }
export interface Refer { on: boolean; url: string; percent: number; amount_cents: number; year_max: number; waiting: number; earned: number; codes: Array<{ code: string; label: string; ends_on: string }> }
export interface Paper { kind: 'agreement' | 'quote' | 'invoice' | 'receipt'; id: string; title: string; number: string; amount_cents: number | null; status: string; at: string; link: string | null }
export interface GiftShop { on: boolean; shown: boolean; min_cents: number; max_cents: number }
export interface GiftOrder { amount: string; buyer_name: string; buyer_email: string; to_name: string; to_email: string; message: string; send_on: string }
export interface PartnerView { first_name: string; code: string; link: string; active: boolean; rate_bp: number; min_cents: number; leads: number; jobs: number; earned_cents: number; sent_cents: number; preparing_cents: number; owed_cents: number;
  lines: Array<{ on: string; service: string; cents: number }>; payouts: Array<{ cents: number; sent: boolean; on: string }>;
  /** a crew company finder (0252): hands over companies instead of clients */
  finder?: { open: boolean; fee_cents: number; rows: Array<{ company: string; on: string; status: string; fee_cents: number }> } | null; companies?: number; companies_active?: number }
export interface CrewCompany { company: string; contact: string; phone: string; email: string; city: string; note: string; agreed: boolean }
export type AskKey = 'storeys' | 'property' | 'yard' | 'driveway' | 'load';
export interface Ask { key: AskKey; label: string; options: Array<{ value: string; label: string }> }
export type Details = Partial<Record<AskKey, string>>;
export interface Estimate { lines: Array<{ service: string; low_cents: number; high_cents: number; covers?: string }>; low_cents: number; high_cents: number; needs: AskKey[]; later: string[]; set?: boolean }
export interface QuoteView {
  gift_cents?: number; gift_ok?: boolean; deposit_back?: boolean; deposit_left_cents?: number; asked_again: boolean; day_passed: boolean; told: boolean;
  number: string; status: string; name: string | null; service: string; address: { line1?: string; city?: string; postal?: string } | null; open: boolean; min_date: string; chosen_date: string | null; preferred_date: string | null;
  subtotal_cents: number; rush: boolean; rush_cents: number; rush_pct: number; discount_code: string | null; discount_cents: number; discount_label: string | null; override_cents: number | null; tax_cents: number; tax_rate_bp: number;
  total_cents: number; deposit_cents: number; needs_deposit: boolean; note: string | null; expires_at: string | null; signed_at: string | null; deposit_paid_at: string | null; job_number: string | null;
  decline_reason: string | null; lines: Array<{ label: string; quantity: number; unit_cents: number; total_cents: number; kind: string }>;
  cancel: { free_hours: number; late_hours: number; mid_pct: number; late_pct: number }; updates: Array<{ label: string; at: string }>;
}
/** What a deposit still asks for: what a gift card or a part payment brought in already is off it, as on the website. */
export const toPay = (q: Pick<QuoteView, 'deposit_cents' | 'gift_cents' | 'deposit_left_cents'>) => q.deposit_left_cents ?? q.deposit_cents - (q.gift_cents ?? 0);
export interface InvoiceView {
  gift_cents?: number; gift_ok?: boolean; net_cents?: number | null; tax_cents?: number | null; bill_to?: string | null; note?: string | null; card_offer?: string | null; card_note?: string | null;
  number: string; status: string; kind: string; amount_cents: number; left_cents: number; due_date: string | null; paid_at: string | null; job_number: string | null; service: string; date: string | null; first_name: string | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }>; money: { total_cents: number; paid_cents: number; balance_cents: number };
  tip?: { on: boolean; max_cents: number; choices: Array<{ pct: number; cents: number }> };
}
export interface AddressItem { line: string; city: string | null; postal: string | null }
export interface CallDay { day: string; label: string; times: Array<{ at: string; label: string }> }
export interface CallView { first_name: string | null; open: boolean; minutes: number; phone_end: string | null; days: CallDay[]; call: { id: string; at: string; when: string; minutes: number; phone_end: string; with: string | null } | null }
export interface TipView { job_number: string; service: string; date: string | null; done: boolean; crew: string | null; first_name: string | null; tipped_cents: number; tip: { on: boolean; max_cents: number; net_cents: number; choices: Array<{ pct: number; cents: number }> } }
export interface ReviewView { job_number: string; service: string; crew: string | null; stars: number | null; note: string | null; done: boolean; google_url: string | null }
export interface RequestView { number: string; status: string; service: string; city: string | null; in_service_area: boolean | null; preferred_date: string | null; created_at: string; first_name: string;
  services?: string[]; details?: Details; call?: { url: string; when: string | null } | null; photos?: number; photos_max?: number; can_add_photos?: boolean; access_saved?: boolean; estimate?: Estimate | null }
export type SignBlock = { t: 'h' | 'p' | 'li' | 'title'; text: string };
export interface SignView { title: string; blocks: SignBlock[]; version: number; status: string; signer_name: string; subject: string; content_sha256: string; consent_text: string }
export interface PayView { status: string; what: 'deposit' | 'invoice' | 'tip' | 'gift' | null; reason: string | null; reference: string; job_number: string | null; amount_cents: number; told: boolean; cards_off: boolean; etransfer: { email: string; message: string; amount: string; steps: string[] } | null; support_email: string }
export interface GuideView { guide: { title: string; blurb: string; site: string; sections: Array<{ slug: string; title: string; blurb: string; blocks: GuideBlock[] }> } | null }
export type GuideBlock =
  | { t: 'h2' | 'h3' | 'p' | 'tip' | 'warn'; text: string; label?: string }
  | { t: 'steps'; items: string[]; start: number }
  | { t: 'ul'; items: string[] }
  | { t: 'flow'; items: Array<{ title: string; detail: string }> }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'img'; src: string; alt: string; phone: boolean; caption: string };
export interface QuoteOptions { services: Array<{ slug: string; name: string; asks?: AskKey[]; from?: string }>; asks?: Ask[]; photos_max?: number; copy: { title: string; intro: string; trust: string[]; callTitle: string; callBody: string; offers: string }; phone: string; phone_display: string }
/** The work and the property: the part of a quote request a signed-in client fills in too. */
export interface QuoteWork { services: string[]; details: Details; property_type: string; address: string; city: string; postal: string; preferred_date: string; access_notes: string }
export interface QuoteForm extends QuoteWork { name: string; phone: string; email: string; message: string; ref: string; friend: string; consent_marketing: boolean }
export interface Message { message: string }
export interface Tokens { token: string; refresh_token: string; expires_in: number }

/** The client slice's calls. Link routes go out as 'public' (the private link token is the key); the rest as the signed-in client. */
export function makeClientApi(call: Call) {
  const pub = <T>(m: 'GET' | 'POST', p: string, b?: unknown): Promise<Answer<T>> => call<T>('public', m, p, b);
  const me = <T>(m: 'GET' | 'POST', p: string, b?: unknown): Promise<Answer<T>> => call<T>('client', m, p, b);
  return {
    emailCode: (email: string) => pub<Message>('POST', '/auth/email-code', { email }),
    emailCodeFinish: (code: string, device?: string) => pub<Tokens>('POST', '/auth/email-code/finish', { code, device }),
    quoteOptions: () => pub<QuoteOptions>('GET', '/client/quote-options'),
    quoteRequest: (f: QuoteForm) => pub<{ number: string; token: string; in_service_area: boolean | null; message: string; quote?: { token?: string; total_cents?: number } | null }>('POST', '/client/quote-request', f),
    estimate: (b: Pick<QuoteWork, 'services' | 'details' | 'property_type'>) => pub<{ estimate: Estimate | null }>('POST', '/client/estimate', b),
    friend: (code: string) => pub<{ percent: number } | null>('GET', `/client/friend/${e(code)}`),
    request: (token: string) => pub<RequestView>('GET', `/client/request/${e(token)}`),
    gifts: () => pub<GiftShop>('GET', '/client/gifts'),
    giftBuy: (b: GiftOrder) => pub<{ pay_token: string }>('POST', '/client/gifts/buy', b),
    giftBalance: (code: string) => pub<Message>('POST', '/client/gifts/balance', { code }),
    giftUse: (on: 'quote' | 'invoice', token: string, code: string, amount: string) => pub<Message>('POST', `/client/${on}/${e(token)}/gift`, { code, amount }),
    partner: (token: string) => pub<PartnerView>('GET', `/client/partner/${e(token)}`),
    partnerCompany: (token: string, b: CrewCompany) => pub<Message>('POST', `/client/partner/${e(token)}/company`, b),
    quote: (token: string) => pub<QuoteView>('GET', `/client/quote/${e(token)}`),
    quoteCode: (token: string, code: string) => pub<Message>('POST', `/client/quote/${e(token)}/code`, { code }),
    quoteAccept: (token: string, date: string, terms: boolean) => pub<{ sign_token: string }>('POST', `/client/quote/${e(token)}/accept`, { date, terms }),
    quoteDecline: (token: string, reason: string) => pub<Message>('POST', `/client/quote/${e(token)}/decline`, { reason }),
    quoteDeposit: (token: string) => pub<{ pay_token: string }>('POST', `/client/quote/${e(token)}/deposit`, {}),
    quoteAgain: (token: string) => pub<Message>('POST', `/client/quote/${e(token)}/again`, {}),
    quoteDay: (token: string, date: string) => pub<Message>('POST', `/client/quote/${e(token)}/day`, { date }),
    paySent: (token: string) => pub<Message>('POST', `/client/pay/${e(token)}/sent`, {}),
    sign: (token: string) => pub<SignView>('GET', `/client/sign/${e(token)}`),
    signNow: (token: string, b: { signed_name: string; consent: boolean; content: string; strokes?: Array<Array<[number, number]>> }) => pub<{ signed: boolean }>('POST', `/client/sign/${e(token)}`, b),
    pay: (token: string) => pub<PayView>('GET', `/client/pay/${e(token)}`),
    invoice: (token: string) => pub<InvoiceView>('GET', `/client/invoice/${e(token)}`),
    invoicePdf: (token: string) => pub<{ type: string; name: string; data: string }>('GET', `/client/invoice/${e(token)}/pdf`),
    invoicePay: (token: string, tip: { tip_choice: string; tip_amount: string; save_card?: boolean }) => pub<{ pay_token: string }>('POST', `/client/invoice/${e(token)}/pay`, tip),
    address: (q: string) => pub<{ items: AddressItem[] }>('GET', `/client/address?q=${e(q)}`),
    call: (token: string) => pub<CallView>('GET', `/client/call/${e(token)}`),
    callBook: (token: string, b: { at: string; phone: string; topic: string }) => pub<Message>('POST', `/client/call/${e(token)}`, b),
    callCancel: (token: string) => pub<Message>('POST', `/client/call/${e(token)}/cancel`, {}),
    tip: (token: string) => pub<TipView>('GET', `/client/tip/${e(token)}`),
    tipPay: (token: string, tip: { tip_choice: string; tip_amount: string }, from: 'account' | 'link') => pub<{ pay_token: string }>('POST', `/client/tip/${e(token)}/pay`, { ...tip, from }),
    review: (token: string) => pub<ReviewView>('GET', `/client/review/${e(token)}`),
    reviewSave: (token: string, stars: number, note: string) => pub<Message>('POST', `/client/review/${e(token)}`, { stars: String(stars), note }),
    account: () => me<Account>('GET', '/client/account'),
    job: (id: string) => me<JobView>('GET', `/client/jobs/${e(id)}`),
    jobChange: (id: string, b: { kind: 'reschedule' | 'add_hours'; date?: string; hours?: string; note?: string; anyway?: boolean }) => me<Message>('POST', `/client/jobs/${e(id)}/change`, b),
    jobDate: (id: string, b: { id: string; accept: boolean; note?: string }) => me<Message>('POST', `/client/jobs/${e(id)}/date`, b),
    freeDays: (id: string, date: string) => me<Array<{ label: string; set: { date: string; anyway?: '1' } }>>('POST', `/client/jobs/${e(id)}/free-days`, { date }),
    jobCancel: (id: string, fee: number, reason: string) => me<Message>('POST', `/client/jobs/${e(id)}/cancel`, { fee, reason, confirm: true }),
    jobContact: (id: string, name: string, phone: string) => me<Message>('POST', `/client/jobs/${e(id)}/contact`, { name, phone }),
    jobRate: (id: string, stars: number, note: string) => me<Message>('POST', `/client/jobs/${e(id)}/rate`, { stars: String(stars), note }),
    jobAgain: (id: string) => me<Message>('POST', `/client/jobs/${e(id)}/again`, {}),
    jobProblem: (id: string, b: { kind: string; body: string; uploads: string[] }, key?: string) => call<Message>('client', 'POST', `/client/jobs/${e(id)}/problem-photos`, b, key),
    refer: () => me<Refer | null>('GET', '/client/refer'),
    papers: () => me<{ papers: Paper[]; labels: Labels }>('GET', '/client/papers'),
    paper: (kind: string, id: string) => me<{ filename: string; data: string }>('GET', `/client/papers/${e(kind)}/${e(id)}`),
    accountRequest: (b: QuoteWork & { notes: string }) => me<Message & { number?: string; token?: string; quote?: { token?: string; total_cents?: number } | null }>('POST', '/client/request', b),
    notices: () => me<NoticePage>('GET', '/client/notices'),
    saveNotices: (choices: NoticeSave[]) => me<NoticePage>('POST', '/client/notices', { choices }),
    profile: (b: { name: string; phone: string; address: string; city: string; texts_on: boolean; birthday?: string }) => me<Message>('POST', '/client/profile', b),
    cardOff: (id: string) => me<Message>('POST', '/client/card-off', { id }),
    repeat: (id: string, status: 'active' | 'paused' | 'ended') => me<Message>('POST', '/client/repeat', { id, status }),
    deleteAccount: (confirm: string) => me<Message>('POST', '/client/delete', { confirm }),
    guide: () => me<GuideView>('GET', '/client/guide'),
    document: (id: string) => me<{ url: string; filename: string }>('GET', `/client/documents/${e(id)}`)
  };
}
export type ClientApi = ReturnType<typeof makeClientApi>;

// ---- pure helpers the screens share (tested in src/client-api.test.ts)
/** "2026-11-20" as "Friday, November 20"; a moment as its day in Toronto. */
export const longDay = (d: string | null | undefined): string => !d || !/^\d{4}-\d{2}-\d{2}/.test(d) ? '' : new Date(`${d.length > 10 ? isoDay(d) : d}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).replace(/ (\d+)$/, '\u00a0$1');
/** "Nov 8, 2026" in Toronto time. */
export const dateTo = (t: string): string => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Toronto' }).replace(/\./g, ''); };
export const hhmm = (t: string | null): string => (t ? clock(t) : '');
export const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T12:00:00Z`).getTime());
export const DONE_JOB = new Set(['completed', 'invoiced', 'paid', 'cancelled']);
/** The three parts of the account home: what to pay, open quotes, jobs not done. Same filters as the website's page. */
export function homeParts(a: Pick<Account, 'quotes' | 'jobs' | 'owed'>) {
  return { owed: a.owed, total: a.owed.reduce((n, r) => n + r.cents, 0), quotes: a.quotes.filter((q) => q.open), jobs: a.jobs.filter((j) => !DONE_JOB.has(j.status)) };
}
/** Step index of a job in the progress bar, or -1 (an assigned job counts as scheduled, an invoiced one as completed). */
export function jobStep(status: string, steps: readonly string[]): number { return steps.indexOf(status === 'assigned' ? 'scheduled' : status === 'invoiced' ? 'completed' : status); }
/** "10 Main St, Ajax" for the line a form saves. */
export const addressLine = (a: { line1?: string; city?: string; postal?: string } | null): string => [a?.line1, a?.city, a?.postal].filter(Boolean).join(', ');
/** What stops a quote request from the signed-out form, in the words the form shows. */
export function quoteMissing(f: Pick<QuoteForm, 'name' | 'phone' | 'email' | 'services'>): string[] {
  return [...(f.services.length ? [] : ['Add the service you need.']), ...(f.name.trim().length < 2 ? ['Add your name.'] : []), ...(!f.phone.trim() && !f.email.trim() ? ['Add a phone number or an email address.'] : [])];
}
/** The questions the chosen services ask, in the order the site asks them. */
export const asksFor = (o: Pick<QuoteOptions, 'services' | 'asks'>, chosen: readonly string[]): Ask[] => (o.asks ?? []).filter((q) => o.services.some((s) => chosen.includes(s.slug) && s.asks?.includes(q.key)));
/** Only the answers the chosen services still ask for: one answered for a service that was taken off again is left out. */
export const answersFor = (asks: readonly Ask[], d: Details): Details => Object.fromEntries(asks.flatMap((q) => (d[q.key] ? [[q.key, d[q.key]]] : [])));
/** The answers of a request in words. */
export const detailRows = (asks: readonly Ask[], d: Details | undefined): Array<[string, string]> => asks.flatMap((q) => { const o = q.options.find((x) => x.value === d?.[q.key]); return o ? [[q.label, o.label] as [string, string]] : []; });
/** "$180 to $240" */
export const rangeText = (low: number, high: number): string => { const d = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`; return low === high ? d(low) : `${d(low)} to ${d(high)}`; };
/** "Answer the size of the yard to see a price range." */
export const askWords = (asks: readonly Ask[], needs: readonly AskKey[]): string => { const l = asks.filter((q) => needs.includes(q.key)).map((q) => q.label.toLowerCase()); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? ''; };
/** Who sent this client, from a link the app was opened with: a referral partner's code (?ref=) or a friend's (?friend=). */
export function sentBy(url: string | null | undefined): { ref?: string; friend?: string } {
  const get = (k: string, n: number) => new RegExp(`[?&]${k}=([A-Za-z0-9]{${n}})(?:&|#|$)`).exec(url ?? '')?.[1]?.toUpperCase();
  const ref = get('ref', 6), friend = get('friend', 8);
  return { ...(ref ? { ref } : {}), ...(friend ? { friend } : {}) };
}
export const PROBLEM_KINDS: Array<{ value: string; label: string }> = [{ value: 'missed', label: 'Something was missed' }, { value: 'quality', label: 'Not clean enough' }, { value: 'damage', label: 'Something is damaged' }, { value: 'safety', label: 'Something is not safe' }, { value: 'other', label: 'Something else' }];
/** The gift card amounts on offer, as whole dollars. */
export const giftChoices = (s: GiftShop): number[] => [25, 50, 100, 200].filter((d) => d * 100 >= s.min_cents && d * 100 <= s.max_cents);

/** The visit to show first: the one under way, else the soonest booked day from today. */
export function nextVisit(a: Pick<Account, 'jobs'>, today: string): Account['jobs'][number] | null {
  const now = a.jobs.find((j) => j.status === 'en_route' || j.status === 'in_progress'); if (now) return now;
  return a.jobs.filter((j) => ['quote_accepted', 'scheduled', 'assigned'].includes(j.status) && j.date !== null && j.date >= today).sort((x, y) => x.date!.localeCompare(y.date!))[0] ?? null;
}
