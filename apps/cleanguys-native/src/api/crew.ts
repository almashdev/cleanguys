// The crew (subcontractor) API: typed wrappers on api.call for the routes in src/features/mobile/slices/crew.ts and the
// built-in /crew/* routes. Pure TypeScript (no React Native import) so it runs under node --test. The words on every page
// come from the server (src/features/subs/copy.ts), so the site and the app read the same sentences.
import type { NoticePage, NoticeSave } from './notices';
import type { Track } from '@almash/kit/steps';
import type { ReadyLine } from '@almash/kit/ready/model';
import type { Answer } from '@almash/kit/native-app/api-core';
import type { FileData } from '../open-file';
import { meridiem } from '../ui/month.ts';

export type Call = <T>(who: 'crew', method: 'GET' | 'POST', path: string, body?: unknown, key?: string) => Promise<Answer<T>>;
const seg = (s: string) => encodeURIComponent(s);

/** A month of a crew company: what was carried in, each line once, what is carried on (the same for Finance and the company). */
export interface Statement { id: string; number: string; month: string; status: string; company: string; opening_cents: number; earned_cents: number; tips_cents: number; paid_cents: number; closing_cents: number; uncollected_cents: number; note: string | null;
  pending: Array<{ label: string; cents: number; client_open: boolean }>; lines: Array<{ kind: string; label: string; day: string; cents: number; client_open: boolean }> }
export interface Msg { message: string }
export interface JobRow { id: string; job_number: string; status: string; service: string; city: string | null; date: string | null; start: string | null; end: string | null; payout_cents: number | null; site: boolean; area?: string | null; address?: string | null }
export interface Notice { id: number; title: string; url: string; at: string; read: boolean }
export interface Issue { key: string; severity: string; message: string; fix: string }
export interface Company { id: string; name: string; status: string; paused_reason: string | null; contact_name: string | null; legal_name: string | null; business_number: string | null; phone: string | null; email: string;
  address: string | null; city: string | null; postal: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null; agreement_signed_at: string | null }
export interface Doc { id: string; kind: string; expires_on: string; status: string; note: string | null; created_at: string; key: string }
export interface Options { services: Array<{ slug: string; name: string }>; areas: Array<{ slug: string; name: string }> }
export interface Dashboard {
  /** The guided steps while it joins; a site from before them sends none. */
  track?: Track | null;
  company: Company; steps: Record<string, boolean>; offers: Array<JobRow & { offer_id: string; mode: string; offer_payout_cents: number; expires_at: string }>; today: JobRow[]; upcoming: JobRow[];
  notices: Notice[]; unread: number; checks: Issue[]; copy: Record<string, string | null>;
}
export interface Account { company: Company; /** What the company is paid, in words; a site from before pay terms sends none. */ pay_terms?: { words: string[] } | null; call?: { url: string; when: string | null } | null; steps: Record<string, boolean>; documents: Doc[]; options: Options; bank: { holder: string; last4: string; verified: boolean } | null; step_labels: Record<string, string>; approved: boolean; copy: Record<string, string> }
export interface JobsPage { open: JobRow[]; done: JobRow[]; copy: Record<string, string> }
export interface JobDetail {
  id: string; job_number: string; status: string; service: string; city: string | null; area?: string | null; date: string | null; start: string | null; end: string | null; payout_cents: number | null; site: boolean; mine: boolean;
  offer_id?: string; mode?: string; offer_payout_cents?: number; expires_at?: string;
  address?: string; client?: string | null; client_phone?: string | null; alt_contact?: { name: string; phone: string | null } | null; notes?: string | null; access_notes?: string | null; ready?: ReadyLine[] | null; weather?: { why: string; summary: string | null } | null; lines?: Array<{ label: string; quantity: number }>;
  checklist: string[]; ticked?: Record<string, boolean>; photos?: Array<{ id: string; kind: string; key: string }>;
  issues?: Array<{ id: string; kind: string; body: string; status: string; answer: string | null; created_at: string }>;
  clocked_in?: string | null; minutes?: number; job_notes?: Array<{ body: string; at: string; from: 'you' | 'dispatch' }>;
}
export interface JobPage { job: JobDetail; copy: Record<string, string | null> }
export interface Earnings { rows: Array<{ job_number: string; service: string; done_at: string | null; payout_cents: number; status: string; eligible_at: string | null; sent_at: string | null; minutes: number }>;
  tips: Array<{ job_number: string; cents: number; at: string; status: string; eligible_at: string | null }>; totals: { waiting: number; sent: number; tips: number }; copy: Record<string, string> }
export interface Calendar { teams: number; custom: boolean; hours: Record<string, { starts: string; ends: string } | null>; off: Array<{ id: string; from: string; to: string; reason: string | null }>;
  days: Array<{ day: string; window: { starts: string; ends: string } | null; off: boolean; jobs: JobRow[] }>; copy: Record<string, string> }
export interface GuideSection { slug: string; kind: string; title: string; blurb: string; html: string }
export interface Guide { portal: string; title: string; blurb: string; sections: GuideSection[] }
export interface SiteDomain { name: string | null; verified: boolean; status: string | null; live: boolean; period_end: string | null; grace_until: string | null; target: string; txt_name: string | null; token: string }
export interface PlanCard { title: string; notice: string | null; note: string | null; before: string | null; receipts: Array<{ number: string; line: string }>;
  plans: Array<{ key: string; name: string; blurb: string; price: string; current: boolean; lines: Array<{ text: string; has: boolean }>; act: 'choose' | 'pay' | 'cancel' | 'resume' | null; label: string | null; ask: string | null }> }
export interface SiteInfo { slug: string; brand_name: string; tagline: string | null; about: string | null; color: string; logo_key: string | null; phone: string | null; email: string | null; status: string; paused_reason: string | null; origin: string; free_origin: string; live_at: string | null; domain: SiteDomain }
export interface Lead { id: string; number: string; name: string; service: string; city: string | null; status: string; created_at: string; quote: { number: string; status: string; total_cents: number } | null }
export interface SitePage {
  on: boolean; company_status: string; root: string | null; fee_pct: number; site: SiteInfo | null; plan_card: PlanCard;
  services: Array<{ slug: string; name: string; floor_cents: number | null; from_cents: number | null }>; leads: Lead[]; copy: Record<string, string>;
}
export interface LeadPage { id: string; number: string; name: string; email: string; phone: string | null; address: string | null; city: string | null; postal: string | null; service: string; preferred_date: string | null; notes: string | null; status: string; created_at: string;
  from_cents: number | null; floor_cents: number | null; quote: { number: string; status: string; total_cents: number; tax_cents: number; deposit_cents: number; sent_at: string | null; lines: Array<{ label: string; quantity: number; total_cents: number }> } | null; copy: Record<string, string> }
export interface SiteSave { brand_name: string; slug: string; tagline: string; about: string; color: string; phone: string; email: string; prices: Array<{ service: string; from: string }>; logo?: string }
export interface Hours { hours: Record<string, [string, string] | null>; teams: string }

export function createCrewApi(call: Call) {
  const get = <T>(p: string) => call<T>('crew', 'GET', p);
  const post = <T = Msg>(p: string, b: unknown = {}, key?: string) => call<T>('crew', 'POST', p, b, key);
  return {
    dashboard: () => get<Dashboard>('/crew/dashboard'),
    account: () => get<Account>('/crew/account'),
    saveProfile: (b: { legal_name: string; contact_name: string; business_number: string; phone: string; address: string; city: string; postal: string; services: string[]; areas: string[] }) => post('/crew/profile', b),
    /** The file went ahead by itself; this names it (src/uploads.ts). */
    sentDocument: (kind: 'insurance' | 'wsib', expires_on: string, upload: string, key?: string) => post('/crew/documents', { kind, expires_on, upload }, key),
    saveBank: (b: { holder: string; institution_no: string; transit_no: string; account_no: string }) => post('/crew/bank', b),
    startAgreement: () => post<{ token: string }>('/crew/agreement'),
    notices: () => get<NoticePage>('/crew/notice-choices'),
    saveNotices: (choices: NoticeSave[]) => post<NoticePage>('/crew/notice-choices', { choices }),
    readNotices: () => post('/crew/notices/read'),
    deleteAccount: (confirm: string) => post('/crew/delete', { confirm }),
    jobs: () => get<JobsPage>('/crew/jobs-page'),
    job: (id: string) => get<JobPage>(`/crew/job-page/${seg(id)}`),
    status: (id: string, status: 'en_route' | 'in_progress' | 'completed', key?: string) => post(`/crew/jobs/${seg(id)}/status`, { status }, key),
    clock: (id: string, action: 'in' | 'out', lat: number | null, lng: number | null) => post(`/crew/jobs/${seg(id)}/clock`, { action, lat, lng }),
    checklist: (id: string, ticked: string[]) => post(`/crew/jobs/${seg(id)}/checklist`, { ticked }),
    note: (id: string, body: string) => post(`/crew/jobs/${seg(id)}/note`, { body }),
    issue: (id: string, kind: string, body: string) => post(`/crew/jobs/${seg(id)}/issue`, { kind, body }),
    reply: (offerId: string, answer: 'accept' | 'decline', reason: string) => post(`/crew/offers/${seg(offerId)}/reply`, { answer, reason }),
    statements: () => get<{ rows: Statement[]; copy: Record<string, string> }>('/crew/statements'),
    statementPdf: (id: string) => get<FileData>(`/crew/statements/${encodeURIComponent(id)}`),
    earnings: () => get<Earnings>('/crew/earnings'),
    calendar: () => get<Calendar>('/crew/calendar'),
    saveHours: (b: Hours) => post('/crew/hours', b),
    addTimeOff: (from: string, to: string, reason: string) => post('/crew/time-off', { action: 'add', from, to, reason }),
    removeTimeOff: (id: string) => post('/crew/time-off', { action: 'remove', id }),
    guide: () => get<Guide>('/crew/guide'),
    file: (key: string) => get<{ content_type: string; data: string }>(`/crew/file?key=${encodeURIComponent(key)}`),
    site: () => get<SitePage>('/crew/site'),
    saveSite: (b: SiteSave) => post('/crew/site', b),
    publish: (live: boolean) => post('/crew/site/publish', { live }),
    setDomain: (domain: string) => post('/crew/site/domain', { domain }),
    checkDomain: () => post('/crew/site/domain/check'),
    plan: (what: 'choose' | 'pay' | 'cancel' | 'resume') => post<{ url?: string; message?: string }>('/crew/site/plan', { do: what }),
    lead: (id: string) => get<LeadPage>(`/crew/site/leads/${seg(id)}`),
    sendQuote: (id: string, lines: Array<{ label: string; quantity: string; unit: string }>, note: string) => post(`/crew/site/leads/${seg(id)}/quote`, { lines, note })
  };
}
export type CrewApi = ReturnType<typeof createCrewApi>;

// ---- small pure helpers the screens share (tested in src/api-crew.test.ts)
/** "2026-11-20" as "Friday, November 20" (a calendar date, no time zone shift), like the site's longDay. */
export function longDay(d: string | null | undefined): string {
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
  return new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).replace(/ (\d+)$/, '\u00a0$1');
}
/** A moment as Toronto day and clock, like the site's when(). */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = new Date(iso); if (Number.isNaN(t.getTime())) return '';
  return meridiem(t.toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }));
}
/** What stops a form from sending, in plain words (empty when it can send). */
export function missing(fields: Array<[string, string | boolean | null | undefined]>): string[] { return fields.filter(([, v]) => !v || (typeof v === 'string' && !v.trim())).map(([n]) => n); }
export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime());
export const isClock = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
/** A price typed as dollars, with a comma or a dot, to a plain number string; '' when it is not a price. */
export function priceText(v: string): string { const t = v.trim().replace(',', '.'); return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? t : ''; }
/** The next status buttons for a job's status, as the site's job page offers them. */
export const NEXT_STATUS: Record<string, Array<['en_route' | 'in_progress' | 'completed', string]>> = {
  scheduled: [['en_route', 'On my way'], ['in_progress', 'Start the job']], assigned: [['en_route', 'On my way'], ['in_progress', 'Start the job']],
  en_route: [['in_progress', 'Start the job']], in_progress: [['completed', 'Job done']]
};
export const OPEN_STATUSES = ['scheduled', 'assigned', 'en_route', 'in_progress'];
export const ISSUE_KINDS: Array<[string, string]> = [['access', 'Cannot get in'], ['weather', 'Weather'], ['damage', 'Damage found'], ['extra_work', 'Client asks for extra work'], ['client', 'About the client'], ['safety', 'Safety'], ['other', 'Something else']];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A site colour that is a six digit hex. */
export const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
// style-allow: a partner company's own colour for its own booking site, saved as data; the app never draws itself in it
export const COLOURS: Array<[string, string]> = [['Blue', '#1e40af'], ['Teal', '#0f766e'], ['Green', '#166534'], ['Purple', '#6b21a8'], ['Red', '#991b1b'], ['Slate', '#334155']];

/** Driving directions from where the phone is, the stops in order. Maps takes nine stops on the way, so a longer day routes the first ten. */
export function directions(stops: ReadonlyArray<string | null | undefined>): string {
  const s = stops.filter((x): x is string => Boolean(x)).slice(0, 10);
  const via = s.length > 1 ? `&waypoints=${encodeURIComponent(s.slice(0, -1).join('|'))}` : '';
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(s[s.length - 1] ?? '')}${via}`;
}
/** The before or after photos a crew may still add: any while the job runs, then only a kind the job has none of. */
export const photosToAdd = (j: Pick<JobDetail, 'status' | 'photos'>): Array<'before' | 'after'> => (['before', 'after'] as const).filter((k) => OPEN_STATUSES.includes(j.status) || (['completed', 'invoiced', 'paid'].includes(j.status) && !(j.photos ?? []).some((p) => p.kind === k)));
