// The client slice's API wrappers (routes: src/features/mobile/slices/client.ts in the site). Pure TypeScript on top of
// api.call, so node --test runs them with a fake call. The server answers the same data the website's pages read.
import type { Answer, Api } from '../api';
import type { ClientRewards } from './rewards';

type Call = Api['call'];
const e = encodeURIComponent;

export interface Labels { job: Record<string, string>; quote: Record<string, string>; invoice: Record<string, string>; steps: string[] }
export interface Account {
  customer: { name: string | null; phone: string | null; address: string | null; city: string | null; texts_on?: boolean; birthday?: string | null } | null;
  rewards?: ClientRewards | null;
  quotes: Array<{ number: string; status: string; token: string; service: string; total_cents: number; expires_at: string | null; open: boolean; created_at: string }>;
  requests: Array<{ number: string; service: string; created_at: string }>;
  jobs: Array<{ id: string; job_number: string; status: string; service: string; date: string | null; preferred_date: string | null; total_cents: number }>;
  invoices: Array<{ id: string; number: string; status: string; token: string; amount_cents: number; due_date: string | null; paid_at: string | null; job_number: string | null }>;
  documents: Array<{ id: string; kind: string; subject: string; created_at: string }>;
  updates: Array<{ label: string; at: string; number: string | null }>;
  series?: Array<{ id: string; number: string; service: string; every_weeks: number; next_on: string; until_on: string | null; status: string; total_cents: number }>;
  labels: Labels;
}
export interface JobView {
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null;
  preferred_date: string | null; crew: string | null; cancel_reason: string | null; alt_contact: { name: string | null; phone: string | null }; ics_url: string | null; tip_token: string | null; tipped_cents: number;
  lines: Array<{ label: string; quantity: number; total_cents: number }>; photos: Array<{ id: string; type: string; url: string }>;
  messages: Array<{ id: string; from: string; body: string; at: string }>;
  changes: Array<{ kind: string; new_date: string | null; hours: number | null; status: string; answer: string | null; created_at: string }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; invoices: Array<{ number: string; amount_cents: number; status: string; token: string }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }> };
  my_rating: { stars: number; note: string | null } | null; can_rate: boolean; review_url: string | null;
  cancel: { fee_cents: number; fee_pct: number; refund_cents: number; paid_cents: number; hours_left: number | null }; added_hour_cents: number; can_change: boolean; updates: Array<{ label: string; at: string }>; labels: Labels;
}
export interface QuoteView {
  number: string; status: string; name: string | null; service: string; address: { line1?: string; city?: string; postal?: string } | null; open: boolean; min_date: string; chosen_date: string | null; preferred_date: string | null;
  subtotal_cents: number; rush: boolean; rush_cents: number; rush_pct: number; discount_code: string | null; discount_cents: number; discount_label: string | null; override_cents: number | null; tax_cents: number; tax_rate_bp: number;
  total_cents: number; deposit_cents: number; gift_cents?: number; needs_deposit: boolean; note: string | null; expires_at: string | null; signed_at: string | null; deposit_paid_at: string | null; job_number: string | null;
  decline_reason: string | null; lines: Array<{ label: string; quantity: number; unit_cents: number; total_cents: number; kind: string }>;
  cancel: { free_hours: number; late_hours: number; mid_pct: number; late_pct: number }; updates: Array<{ label: string; at: string }>;
}
/** What a card payment asks for: the part a gift card paid already is off it, as on the website. */
export const toPay = (cents: number, gift?: number) => cents - (gift ?? 0);
export interface InvoiceView {
  number: string; status: string; kind: string; amount_cents: number; gift_cents?: number; due_date: string | null; paid_at: string | null; job_number: string | null; service: string; date: string | null; first_name: string | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }>; money: { total_cents: number; paid_cents: number; balance_cents: number };
  tip?: { on: boolean; max_cents: number; choices: Array<{ pct: number; cents: number }> };
}
export interface TipView { job_number: string; service: string; date: string | null; done: boolean; crew: string | null; first_name: string | null; tipped_cents: number; tip: { on: boolean; max_cents: number; net_cents: number; choices: Array<{ pct: number; cents: number }> } }
export interface ReviewView { job_number: string; service: string; crew: string | null; stars: number | null; note: string | null; done: boolean; google_url: string | null }
export interface RequestView { number: string; status: string; service: string; city: string | null; in_service_area: boolean | null; preferred_date: string | null; created_at: string; first_name: string }
export type SignBlock = { t: 'h' | 'p' | 'li' | 'title'; text: string };
export interface SignView { title: string; blocks: SignBlock[]; version: number; status: string; signer_name: string; subject: string; content_sha256: string; consent_text: string }
export interface PayView { status: string; what: 'deposit' | 'invoice' | 'tip' | null; reason: string | null; reference: string; job_number: string | null; amount_cents: number; cards_off: boolean; etransfer: { email: string; message: string; amount: string; steps: string[] } | null; support_email: string }
export interface GuideView { guide: { title: string; blurb: string; site: string; sections: Array<{ slug: string; title: string; blurb: string; blocks: GuideBlock[] }> } | null }
export type GuideBlock =
  | { t: 'h2' | 'h3' | 'p' | 'tip' | 'warn'; text: string; label?: string }
  | { t: 'steps'; items: string[]; start: number }
  | { t: 'ul'; items: string[] }
  | { t: 'flow'; items: Array<{ title: string; detail: string }> }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'img'; src: string; alt: string; phone: boolean; caption: string };
export interface QuoteOptions { services: Array<{ slug: string; name: string }>; copy: { title: string; intro: string; trust: string[]; callTitle: string; callBody: string; offers: string }; phone: string; phone_display: string }
export interface QuoteForm { name: string; phone: string; email: string; service: string; property_type: string; address: string; city: string; postal: string; preferred_date: string; message: string; consent_marketing: boolean }
export interface Message { message: string }
export interface Tokens { token: string; refresh_token: string; expires_in: number }

/** The client slice's calls. Link routes go out as 'public' (the private link token is the key); the rest as the signed-in client. */
export function makeClientApi(call: Call) {
  const pub = <T>(m: 'GET' | 'POST', p: string, b?: unknown): Promise<Answer<T>> => call<T>('public', m, p, b);
  const me = <T>(m: 'GET' | 'POST', p: string, b?: unknown): Promise<Answer<T>> => call<T>('client', m, p, b);
  return {
    signUp: (email: string, password: string) => pub<{ tokens: Tokens | null; message: string }>('POST', '/auth/sign-up', { email, password }),
    forgot: (email: string) => pub<Message>('POST', '/auth/forgot', { email }),
    emailLink: (email: string) => pub<Message>('POST', '/auth/email-link', { email }),
    quoteOptions: () => pub<QuoteOptions>('GET', '/client/quote-options'),
    quoteRequest: (f: QuoteForm) => pub<{ number: string; token: string; in_service_area: boolean | null; message: string }>('POST', '/client/quote-request', f),
    request: (token: string) => pub<RequestView>('GET', `/client/request/${e(token)}`),
    quote: (token: string) => pub<QuoteView>('GET', `/client/quote/${e(token)}`),
    quoteCode: (token: string, code: string) => pub<Message>('POST', `/client/quote/${e(token)}/code`, { code }),
    quoteAccept: (token: string, date: string, terms: boolean) => pub<{ sign_token: string }>('POST', `/client/quote/${e(token)}/accept`, { date, terms }),
    quoteDecline: (token: string, reason: string) => pub<Message>('POST', `/client/quote/${e(token)}/decline`, { reason }),
    quoteDeposit: (token: string) => pub<{ pay_token: string }>('POST', `/client/quote/${e(token)}/deposit`, {}),
    sign: (token: string) => pub<SignView>('GET', `/client/sign/${e(token)}`),
    signNow: (token: string, b: { signed_name: string; consent: boolean; content: string; strokes?: Array<Array<[number, number]>> }) => pub<{ signed: boolean }>('POST', `/client/sign/${e(token)}`, b),
    pay: (token: string) => pub<PayView>('GET', `/client/pay/${e(token)}`),
    invoice: (token: string) => pub<InvoiceView>('GET', `/client/invoice/${e(token)}`),
    invoicePay: (token: string, tip: { tip_choice: string; tip_amount: string }) => pub<{ pay_token: string }>('POST', `/client/invoice/${e(token)}/pay`, tip),
    tip: (token: string) => pub<TipView>('GET', `/client/tip/${e(token)}`),
    tipPay: (token: string, tip: { tip_choice: string; tip_amount: string }, from: 'account' | 'link') => pub<{ pay_token: string }>('POST', `/client/tip/${e(token)}/pay`, { ...tip, from }),
    review: (token: string) => pub<ReviewView>('GET', `/client/review/${e(token)}`),
    reviewSave: (token: string, stars: number, note: string) => pub<Message>('POST', `/client/review/${e(token)}`, { stars: String(stars), note }),
    account: () => me<Account>('GET', '/client/account'),
    job: (id: string) => me<JobView>('GET', `/client/jobs/${e(id)}`),
    jobChange: (id: string, b: { kind: 'reschedule' | 'add_hours'; date?: string; hours?: string; note?: string }) => me<Message>('POST', `/client/jobs/${e(id)}/change`, b),
    jobCancel: (id: string, fee: number, reason: string) => me<Message>('POST', `/client/jobs/${e(id)}/cancel`, { fee, reason, confirm: true }),
    jobContact: (id: string, name: string, phone: string) => me<Message>('POST', `/client/jobs/${e(id)}/contact`, { name, phone }),
    jobRate: (id: string, stars: number, note: string) => me<Message>('POST', `/client/jobs/${e(id)}/rate`, { stars: String(stars), note }),
    accountRequest: (b: { service: string; address: string; city: string; preferred_date: string; notes: string }) => me<Message>('POST', '/client/request', b),
    profile: (b: { name: string; phone: string; address: string; city: string; texts_on: boolean; birthday?: string }) => me<Message>('POST', '/client/profile', b),
    repeat: (id: string, status: 'active' | 'paused' | 'ended') => me<Message>('POST', '/client/repeat', { id, status }),
    deleteAccount: (confirm: string) => me<Message>('POST', '/client/delete', { confirm }),
    guide: () => me<GuideView>('GET', '/client/guide'),
    document: (id: string) => me<{ url: string; filename: string }>('GET', `/client/documents/${e(id)}`)
  };
}
export type ClientApi = ReturnType<typeof makeClientApi>;

// ---- pure helpers the screens share (tested in src/client-api.test.ts)
/** "2026-11-20" as "Friday, November 20" (a calendar date, no zone shift). */
export const longDay = (d: string | null | undefined): string => !d || !/^\d{4}-\d{2}-\d{2}/.test(d) ? '' : new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** "Nov 8, 2026" in Toronto time. */
export const dateTo = (t: string): string => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Toronto' }).replace(/\./g, ''); };
export const hhmm = (t: string | null): string => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) : '');
export const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T12:00:00Z`).getTime());
export const DONE_JOB = new Set(['completed', 'invoiced', 'paid', 'cancelled']);
/** The three parts of the account home: what to pay, open quotes, jobs not done. Same filters as the website's page. */
export function homeParts(a: Pick<Account, 'quotes' | 'jobs' | 'invoices'>) {
  return { toPay: a.invoices.filter((i) => i.status !== 'paid' && i.status !== 'void'), quotes: a.quotes.filter((q) => q.open), jobs: a.jobs.filter((j) => !DONE_JOB.has(j.status)) };
}
/** Step index of a job in the progress bar, or -1 (an assigned job counts as scheduled, an invoiced one as completed). */
export function jobStep(status: string, steps: readonly string[]): number { return steps.indexOf(status === 'assigned' ? 'scheduled' : status === 'invoiced' ? 'completed' : status); }
/** "10 Main St, Ajax" for the line a form saves. */
export const addressLine = (a: { line1?: string; city?: string; postal?: string } | null): string => [a?.line1, a?.city, a?.postal].filter(Boolean).join(', ');
/** What stops a quote request from the signed-out form, in the words the form shows. */
export function quoteMissing(f: Pick<QuoteForm, 'name' | 'phone' | 'email' | 'service'>): string[] {
  return [...(f.name.trim().length < 2 ? ['Add your name.'] : []), ...(!f.phone.trim() && !f.email.trim() ? ['Add a phone number or an email address.'] : []), ...(f.service ? [] : ['Add the service you need.'])];
}

/** The visit to show first: the one under way, else the soonest booked day from today. */
export function nextVisit(a: Pick<Account, 'jobs'>, today: string): Account['jobs'][number] | null {
  const now = a.jobs.find((j) => j.status === 'en_route' || j.status === 'in_progress'); if (now) return now;
  return a.jobs.filter((j) => ['quote_accepted', 'scheduled', 'assigned'].includes(j.status) && j.date !== null && j.date >= today).sort((x, y) => x.date!.localeCompare(y.date!))[0] ?? null;
}
