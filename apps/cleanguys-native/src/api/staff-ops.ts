// Staff pages beyond the lists of jobs and money, in the app (server: src/features/mobile/slices/staff-ops.ts in the site).
// Pure TypeScript, so it runs under node --test: the caller passes `call` (api.call from session.ts). Reads and actions go
// by the site page's own names; the server allows only its list and the database checks the role.
import type { Answer } from '@almash/kit/native-app/api-core';

type Call = <T>(who: 'public' | 'staff', method: 'GET' | 'POST', path: string, body?: unknown) => Promise<Answer<T>>;
export type Vals = Record<string, string | boolean | number>;
/** The page's words that the server sends with its data (the site's own module, src/features/staff-ops/copy.ts). */
export type Copy = Record<string, string>;
export interface Done { message: string; id?: string; number?: string }

export function createStaffOpsApi(call: Call) {
  const post = <T>(path: string, body: unknown) => call<T>('staff', 'POST', path, body);
  return {
    read: <T, C = Copy>(name: string, params: Record<string, string> = {}) => post<{ copy: C; data: T }>('/staff/ops/read', { name, params }),
    act: (name: string, params: Vals) => post<Done>('/staff/ops/act', { name, params }),
    chat: <T>(body: Record<string, unknown>) => post<T>('/staff/ops/chat', body),
    academy: <T>(body: Record<string, unknown>) => post<T>('/staff/ops/academy', body),
    bugs: <T>(body: Record<string, unknown>) => post<T>('/staff/ops/bugs', body),
    docs: <T>(body: Record<string, unknown>) => post<T>('/staff/ops/docs', body)
  };
}
export type StaffOpsApi = ReturnType<typeof createStaffOpsApi>;

// ------------------------------------------------------------------ the shapes the pages read
export interface Unanswered { sla_minutes: number; rows: Array<{ kind: string; label?: string; act?: string; ref: string; who: string; since: string; preview: string; url: string; minutes: number; late: boolean; phone: string | null }> }
export interface Msg { direction: 'in' | 'out'; body: string; at: string }
export interface Thread { id: string; phone: string; name: string | null; last_at: string; unread: number; opted_out: boolean; last: Msg | null; messages: Msg[] | null }
export interface Todo { id: string; title: string; detail: string | null; due_at: string | null; url: string | null; overdue: boolean; assignee_name: string | null; role: string | null }
export interface AlertRow { id: string; tier: string; title: string; url: string; created_at: string; read_at: string | null }
export interface Alerts { unread: number; rows: AlertRow[] }
export interface NoticePref { code: string; label: string; trigger: string; locked: boolean; email: boolean }
export interface Now { visitors: number; hot_visitors: number; leads_waiting: number; texts_waiting: number; open_todos: number; jobs_today: number; jobs_in_progress: number; crews_clocked_in: number; open_problems: number; unread_alerts: number }
export interface Visitors { on_site_now: number; live_minutes: number; rows: Array<{ sid: string; first_at: string; last_at: string; landing: string | null; last_path: string | null; device: string | null; referrer: string | null; from_ad: boolean; pages: number; score: number; level: string; reasons: string[]; live: boolean; lead_id: string | null; name: string | null }> }
export interface Hit { kind: string; title: string; sub: string; url: string }
export interface Issue { key: string; severity: string; label: string; message: string; fix: string }
export interface DataIssues { subs: Array<{ id: string; name: string; status: string; issues: Issue[] }>; clients: Array<{ id: string; name: string; job_id: string | null; issues: Issue[] }> }
export interface Claim { code: string; first_name: string; email: string; phone: string | null; prize: string; claimed_at: string; expires_at: string; used_at: string | null; lead_id: string | null }
export interface Prize { key: string; label: string; short: string; weight: number; active: boolean; replay: boolean; rare: boolean }
export interface Prizes { prizes: Prize[]; plays_30d: number; claims_30d: number }
export interface Chats { tag: string; admin: boolean; groups: Array<{ grp: string; title: string; url: string | null; joined_at: string | null }> }
export interface Seo {
  link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null; clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number };
  vault: boolean; keys: boolean; grid: { indexed: number; total: number; terms: number; properties: number; places: number } | null;
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>;
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>;
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>;
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }>;
}
/** A document to sign as the app shows it (kit sign-docs DocRow and DocView). */
export interface SignRow { id: string; number: string; title: string; state: string; signers: Array<{ name: string }> }
export interface SignOne { id: string; number: string; title: string; state: string; by: string | null; sent_at: string | null; withdrawn_why: string | null; any_signed: boolean;
  signers: Array<{ id: string; name: string; email: string; signed_at: string | null; opened_at: string | null; ended: boolean; can_remind: boolean }> }
export interface SignCopy { title?: string; app?: string; empty?: string; lines?: Record<string, { state: string; line: string }> }
/** Prices of companies side by side (kit supplier-quotes QuoteBoard), with the words of the page for each. */
export interface PriceBoard { items: Array<{ id: string; title: string; spec: string | null; closed: boolean; about: { label: string; href: string } | null; quotes: Array<{ id: string; supplier: string }> }> }
export interface PriceCopy { title?: string; app?: string; empty?: string; noQuote?: string; lines?: Record<string, { price: string; line: string; state: string | null }> }
export interface CompanyDoc { id: string; kind: string; title: string; notes: string | null; expires_on: string | null; archived: boolean; version: number; days_left: number | null;
  current: { id: string; size_bytes: number; created_at: string; note: string | null } | null; history: Array<{ id: string; version: number; created_at: string; note: string | null }> }

// chat (kit chat Inbox)
export interface ChatRow { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null; assigned_to: string | null; last_body: string | null; unread: number; needs_reply: boolean }
export interface ChatMsg { id: number; sender: string; body: string; staff: string | null; staff_only: boolean }
export interface ChatThread { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null; lead_ref: string | null; tastes?: Array<{ name: string; liked: boolean }>; email_stopped?: boolean; visitor_online: boolean; visitor_typing: boolean; messages: ChatMsg[] }
export const CHAT_FILTERS: ReadonlyArray<readonly [string, string]> = [['open', 'Open'], ['waiting', 'Waiting'], ['mine', 'Mine'], ['closed', 'Closed']];
export const CHAT_WORDS: Record<string, string> = { ai: 'Assistant', waiting: 'Waiting for a person', human: 'With a person', closed: 'Closed' };

// bug reports
export const BUG_STATUS: ReadonlyArray<readonly [string, string]> = [['new', 'New'], ['triaged', 'Triaged'], ['fixed', 'Fixed'], ['wont_fix', "Won't fix"]];
export const BUG_SEVERITY: ReadonlyArray<readonly [string, string]> = [['blocks_work', 'Blocks my work'], ['annoying', 'Annoying'], ['cosmetic', 'Cosmetic']];
export const label = (list: ReadonlyArray<readonly [string, string]>, k: string) => list.find(([x]) => x === k)?.[1] ?? k;
export interface BugLog { at: string; kind: string; msg: string; status?: number }
export interface BugRow { id: string; number: string; status: string; severity: string; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: BugLog[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null }

// guide and academy (kit learn)
export interface GuideRead { portal: string; title: string; blurb: string; sections: Array<{ slug: string; kind: string; title: string; blurb: string; html: string }> }
export type Visual =
  | { kind: 'flow'; heading: string; alt: string; steps: Array<{ icon: string; label: string }> }
  | { kind: 'dodont'; heading: string; alt: string; pairs: Array<{ do: string; dont: string }> }
  | { kind: 'icons'; heading: string; alt: string; items: Array<{ icon: string; text: string }> }
  | { kind: 'pic'; heading: string; alt: string; src: string; w: number; h: number; pins?: Array<{ n: number; x: number; y: number; label: string }>; text?: string };
export interface Scene { caption: string; say?: string; points?: string[]; image?: { src: string; alt: string }; visual?: Visual }
export interface HomeSection { slug: string; title: string; blurb: string; status: 'passed' | 'open' | 'locked'; best_bps: number | null; lessons: number; questions: number }
export interface AcademyHome { pass_bps: number; gate: boolean; admin: boolean; role: string; paths: Array<{ code: string; title: string; blurb: string; mine: boolean; sections: HomeSection[] }> }
export interface StudySection {
  slug: string; title: string; blurb: string; status: 'passed' | 'open' | 'locked'; pass_bps: number;
  lessons: Array<{ id: string; title: string; scenes: Scene[]; seen: boolean }>;
  questions: Array<{ id: string; prompt: string; options: string[] }>;
  last: { score_bps: number; passed: boolean; at: string; correct: number; total: number; results: Array<{ id: string; right: boolean; explain: string }> } | null;
}
/** Basis points as the site writes them: 8000 is "80%". */
export const bps = (n: number | null | undefined): string => (n == null ? '' : `${Math.round(n / 100)}%`);
/** The academy's words for a section's status. */
export const STATUS_WORDS: Record<string, string> = { passed: 'Passed', open: 'Open', locked: 'Locked' };
/** The sections a path lists that a person has passed. */
export const passedCount = (sections: Array<{ status: string }>) => sections.filter((s) => s.status === 'passed').length;
/** Whether every question has an answer (the site's form is `required` on each). */
export const allAnswered = (answers: Array<number | null>, total: number) => answers.length === total && answers.every((a) => a !== null);
/** The phone link for a number: digits and a leading plus only. */
export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
/** "2 days left", "today", "ended 3 days ago": how long a document has, in the site's words. */
export const daysWords = (d: number | null): string => (d === null ? '' : d < 0 ? `ended ${-d} days ago` : d === 0 ? 'today' : `${d} days left`);
/** Documents ending within 30 days, as the site's banner counts them. */
export const ending = (docs: CompanyDoc[]) => docs.filter((r) => !r.archived && r.days_left !== null && r.days_left <= 30);
export const endingWords = (docs: CompanyDoc[]) => { const e = ending(docs); return e.length ? `${e.length === 1 ? 'One document ends' : `${e.length} documents end`} within 30 days: ${e.map((r) => r.title).join(', ')}.` : ''; };
/** Which of the names a role may open on the live page: the field tiles are for Admin, Sales and Dispatch. */
export const seesField = (role: string | null) => role === 'admin' || role === 'sales' || role === 'dispatch';
/** The share of a prize's weight out of the prizes on, in percent. */
export const chance = (p: Prize, all: Prize[]) => { const total = all.filter((x) => x.active).reduce((a, x) => a + x.weight, 0); return total && p.active ? Math.round((p.weight / total) * 100) : null; };
