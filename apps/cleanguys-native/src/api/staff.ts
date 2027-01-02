// Staff routes of the CleanGuys API (server: src/features/mobile/slices/staff.ts in the site). Pure TypeScript, so it
// runs under node --test: the caller passes `call` (api.call from session.ts). Reads and actions go by the site page's
// own names; the server allows only its list and the database checks the role.
import { isoDay } from '@almash/kit/time';
import type { Answer } from '@almash/kit/native-app/api-core';

type Call = <T>(who: 'public' | 'staff', method: 'GET' | 'POST', path: string, body?: unknown, key?: string) => Promise<Answer<T>>;
export type StaffRole = 'admin' | 'sales' | 'dispatch' | 'finance';
export interface StaffMe { id: string; name: string; role: StaffRole; functions: string[]; suspended: boolean; grace: boolean; restore: { reason: string | null; requested_at: string | null } | null }
export interface SignedIn { token: string; role: StaffRole; name: string; functions: string[]; expires_at: string }
/** A money action's first answer: the words to confirm, the amount and a one-use id (server: slices/confirm.ts). */
export interface Confirm { message: string; amount: string; confirm_id: string }
/** What an action answers: the site's words, the new record's id when the site would open it, or a confirm step. */
export interface Done { message: string; id?: string; confirm?: Confirm }
/** The same fields again, confirmed: the second call of a money action. */
export const confirmed = <T extends Record<string, unknown>>(params: T, c: Confirm) => ({ ...params, confirm: true, confirm_id: c.confirm_id, confirm_amount: c.amount });
/** A form's values: text, a switch, a list of quote lines or photos. */
export type Params = Record<string, string | boolean | string[] | Array<Record<string, string>>>;

export function createStaffApi(call: Call) {
  return {
    /** Step one: a flow for the code, or `enrol` (words to show) when the account has no authenticator yet. */
    begin: (email: string, password: string) => call<{ flow: string; second_step: string } | { enrol: string }>('public', 'POST', '/staff/auth/begin', { email, password }),
    finish: (flow: string, code: string, device: string) => call<SignedIn>('public', 'POST', '/staff/auth/finish', { flow, code, device }),
    signOut: () => call<Record<string, never>>('staff', 'POST', '/staff/sign-out', {}),
    me: () => call<StaffMe>('staff', 'GET', '/staff/me'),
    restore: () => call<{ message: string }>('staff', 'POST', '/staff/restore', {}),
    read: <T>(name: string, params: Record<string, string | number> = {}) => call<T>('staff', 'POST', '/staff/read', { name, params }),
    // evidence photos have their own route (a larger body, the fee checked before anything is stored)
    // an expense with the picture of its receipt has its own route too
    act: (name: string, params: Params, key?: string) => call<Done>('staff', 'POST', name === 'attachEvidence' ? '/staff/evidence' : params.receipt ? '/staff/expense-file' : '/staff/act', { name, params }, key),
    /** The receipt of an expense, or a company's statement as a PDF. */
    paper: (kind: 'receipt' | 'statement', id: string) => call<{ type: string; name: string; data: string }>('staff', 'POST', '/staff/paper', { kind, id }),
    call: (kind: string, id: string, n = 0) => call<{ url: string }>('staff', 'POST', '/staff/call', { kind, id, n: String(n) }),
    showNumber: (kind: string, id: string) => call<{ numbers: Array<{ label: string; phone: string }> }>('staff', 'POST', '/staff/number', { kind, id }),
    file: (key: string) => call<{ type: string; data: string }>('staff', 'POST', '/staff/file', { key })
  };
}
export type StaffApi = ReturnType<typeof createStaffApi>;

/** Who may open which staff page: the site's menu (src/features/staff/Shell.tsx). No list: every role. */
export const MENU: Array<{ href: string; label: string; roles?: StaffRole[] }> = [
  { href: '/staff', label: 'Overview' },
  { href: '/staff/todos', label: 'To do' },
  { href: '/staff/live', label: 'Live' },
  { href: '/staff/unanswered', label: 'Unanswered', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/inbox', label: 'Inbox', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/chat', label: 'Live chat', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/search', label: 'Search', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/leads', label: 'Leads', roles: ['admin', 'sales'] },
  { href: '/staff/listings', label: 'Listings', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/social', label: 'Social plan', roles: ['admin', 'sales'] },
  { href: '/staff/quotes', label: 'Quotes', roles: ['admin', 'sales'] },
  { href: '/staff/jobs', label: 'Jobs', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/schedule', label: 'Schedule', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/subcontractors', label: 'Subcontractors', roles: ['admin', 'dispatch', 'finance', 'sales'] },
  { href: '/staff/supplier-prices', label: 'Supplier prices', roles: ['admin', 'dispatch', 'finance'] },
  { href: '/staff/reviews', label: 'Reviews', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/documents', label: 'Documents to sign', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/company-documents', label: 'Company documents', roles: ['admin'] },
  { href: '/staff/check-ins', label: 'Check-ins', roles: ['admin', 'dispatch'] },
  { href: '/staff/incidents', label: 'Problems', roles: ['admin', 'dispatch'] },
  { href: '/staff/kpis', label: 'Numbers', roles: ['admin', 'finance', 'sales'] },
  { href: '/staff/payments', label: 'Payments', roles: ['admin', 'finance'] },
  { href: '/staff/invoices', label: 'Invoices to anyone', roles: ['admin', 'finance'] },
  { href: '/staff/statements', label: 'Company statements', roles: ['admin', 'finance'] },
  { href: '/staff/expenses', label: 'Expenses' },
  { href: '/staff/tips', label: 'Tips' },
  { href: '/staff/payouts', label: 'Payouts', roles: ['admin', 'finance'] },
  { href: '/staff/accounting', label: 'Accounting', roles: ['admin', 'finance'] },
  { href: '/staff/approvals', label: 'Approvals', roles: ['admin', 'finance'] },
  { href: '/staff/disputes', label: 'Disputes', roles: ['admin', 'finance'] },
  { href: '/staff/data-checks', label: 'Data checks', roles: ['admin', 'dispatch', 'finance', 'sales'] },
  { href: '/staff/visitors', label: 'Visitors', roles: ['admin', 'sales'] },
  { href: '/staff/seo', label: 'SEO' },
  { href: '/staff/games', label: 'Prize games', roles: ['admin', 'sales'] },
  { href: '/staff/alerts', label: 'Alerts' },
  { href: '/staff/guide', label: 'Guide' },
  { href: '/staff/academy', label: 'Academy' },
  { href: '/staff/work-chats', label: 'Work chats' },
  { href: '/staff/agents', label: 'Agents' },
  { href: '/staff/bug-reports', label: 'Bug reports' },
  { href: '/admin', label: 'Jobs and money', roles: ['admin'] },
  { href: '/staff/promos', label: 'Promo codes', roles: ['admin'] },
  { href: '/staff/referrals', label: 'Referral partners', roles: ['admin', 'sales', 'finance'] },
  { href: '/staff/crew-leads', label: 'Crew companies to call', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/gift-cards', label: 'Gift cards', roles: ['admin', 'sales', 'finance'] }
];
export const menuFor = (role: StaffRole | null) => MENU.filter((m) => !m.roles || (role !== null && m.roles.includes(role)));
/** The role may act as one of these (Admin may act as every role), as the pages' `can(...)`. */
export const can = (role: StaffRole | null, ...roles: StaffRole[]) => role === 'admin' || (role !== null && roles.includes(role));

/** Cents as dollars, the way CleanGuys writes money: "$1,130.00" (the site's lib/money). */
export const dollars = (cents: number | null | undefined): string => `$${((cents ?? 0) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** The calendar day of a value: a date as it is, a moment as its day in Toronto (an evening there is already the next day in UTC). */
const dayOf = (d: string): string => (d.length > 10 ? isoDay(d) : d);
/** "2026-11-20" as "Friday, November 20". */
export const longDay = (d: string | null | undefined): string => {
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
  return new Date(`${dayOf(d)}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).replace(/ (\d+)$/, '\u00a0$1');
};
/** "2026-11-20" moved by days. */
export const shift = (d: string, days: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
/** "quote_accepted" as the site's pill words. */
export const pill = (s: string) => s.replace(/_/g, ' ');
/** "1" of something, "2" of somethings. */
export const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
/** What a form still needs before it can send, in the site's words ("Add the amount and the reason."). */
export const missing = (need: Array<[string, string]>, values: Record<string, unknown>) => need.filter(([k]) => !String(values[k] ?? '').trim()).map(([, w]) => w);
