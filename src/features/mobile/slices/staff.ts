import { createHmac, timingSafeEqual } from 'node:crypto';
import { CREW_LEAD_DONE } from '@/features/referrals/crew-leads';
import { applyCheck, HubKeys, rand, standing, verifyAssertion, type CheckReply, type StaffSession } from '@almash/kit/sso';
import { requestHubCall } from '@almash/kit/comms';
import { callTap } from '@almash/kit/leads';
import { env } from '@/lib/env';
import { door, server, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { hubAsk, hubData, ROLE_MAP, ROLES, type Role } from '@/server/session';
import { mayOpenFile } from '@/server/staff-files';
import { newToken, storeFile, tokenHash } from '@/server/sub';
import { giveBackGiftCard } from '@/server/gift-refund';
import { sendRefund } from '@/server/refund';
import { dropReceipt, storeReceipt, type StoredReceipt } from '@/server/receipts';
import { paperPdf, type Paper } from '@/server/paper-pdf';
import { monthName } from '@/features/money/days';
import { totals, type Line } from '@/features/money/lines';
import { documents } from '@/integrations/esign';
import { GONE, wentOnTime } from '@/server/files-kept';
import { stepSaid } from '@/features/staff/steps';
import { heatLine, type Heat } from '@/features/staff/heat';
import { ledgerCsv, ledgerTables, VIEWS } from '@/features/staff/ledger';
import { declinedWords } from '@/features/client/labels';
import { callSaid, hoursInput, hoursSaid } from '@/features/meetings/model';
import { COMMISSION, PAY, payForApp, payParams, type Commission, type PayTerms } from '@/features/subs/program';
import { dollars } from '@/lib/money';
import { rateHit, rateKeyOf } from '@/server/request';
import { uploadKey } from '@almash/kit/uploads/server';
import { once, ownerOf, receive, uploadedKeys } from '@/server/uploads';
import { bearerToken, readSignIn, type MobileRoute } from '../contract';
import { done, fail, received, type MobileCtx, type MobileModule } from '../respond';
import { confirmStep, echo, typedCents } from './confirm';

// Staff in the native app (REQ-094). Sign-in is the hub's, with its second step, never a password alone: the server
// trades the hub's signed assertion (the same checks as /sso/callback) for an opaque token of 32 random bytes, and keeps
// only its SHA-256 (app.staff_app_session, 0078). Every call reads that row, asks the hub every 5 minutes whether the
// person is still active (the website's rule, kit sso), and reaches the data only through the door, so the database
// checks the person, the second step and the role exactly as on the website. Sibling slices (staff ops, Admin) use
// `staffSession` and `staffDoor`; docs/apps/native-slices.md "Staff sign-in".

/** The signed-in staff member behind an app token. `id` and `aal` are what the door needs. */
export interface AppStaff { id: string; aal: string; role: Role; sid: string; name: string; suspended: boolean; grace: boolean; token_sha256: string }
interface Row { staff_id: string; sid: string; aal: string; role: string; name: string; sfa: number; mv: number; checked_at: number; expires_at: number; suspended: boolean }

/** The staff member for this request (Authorization: Bearer <43 characters>), or null. A token the database or the hub
 *  no longer accepts is ended here; while the hub does not answer, the session works for 30 minutes without money. */
export async function staffSession(req: Request): Promise<AppStaff | null> {
  const t = bearerToken(req.headers.get('authorization'), 'crew');
  if (!t) return null;
  const token_sha256 = tokenHash(t);
  const r = await server<Row | null>('staff_app_session_state', { token_sha256 });
  if (!r || !(ROLES as readonly string[]).includes(r.role) || r.aal !== 'aal2') return null;
  const s: StaffSession = { sid: r.sid, staff_id: r.staff_id, role: r.role, functions: [], aal: r.aal, sfa: Number(r.sfa), mv: Number(r.mv), checked_at: Number(r.checked_at), exp: Number(r.expires_at) };
  let grace = false;
  const st = standing(s, false);
  if (st.state === 'ended') return null;
  if (st.state === 'check') {
    try {
      const next = applyCheck(s, (await hubData('/internal/v1/sso/check', { sid: s.sid, biz: env.slug })) as CheckReply);
      if (!next) { await server('staff_revoke', { sid: s.sid }); return null; }
      await server('staff_app_session_checked', { token_sha256, sfa: next.sfa, mv: next.mv });
    } catch {
      if (standing(s, false, undefined, false).state === 'ended') return null;
      grace = true;
    }
  }
  return { id: r.staff_id, aal: r.aal, role: r.role as Role, sid: r.sid, name: r.name, suspended: r.suspended === true, grace, token_sha256 };
}

export const SUSPENDED = 'Your access to the staff portal is suspended. Ask for it back in Settings.';
/** Answers a staff route: 401 when not signed in, 429 past the person's own limit for the route, refused when suspended
 *  (unless `suspended` allows it) or when the route is for an Admin. `run` reads and writes only through `door(me, ...)`. */
export async function staffDoor(ctx: Pick<MobileCtx, 'req' | 'route'>, run: (me: AppStaff) => Promise<Response>, o: { admin?: boolean; suspended?: boolean } = {}): Promise<Response> {
  const me = await staffSession(ctx.req);
  if (!me) return fail('Sign in again to continue.', 'auth', 401);
  // per person after the sign-in, on top of the address limit of the route handler
  if (!(await rateHit(`m:staff:${ctx.route.path}`, await rateKeyOf(me.id), ctx.route.perMinute, '1 minute'))) return fail('Too many tries. Wait a minute and try again.', 'rate', 429);
  if (me.suspended && !o.suspended) return fail(SUSPENDED, 'refused', 403);
  if (o.admin && me.role !== 'admin') return fail('This needs an Admin.', 'refused', 403);
  return run(me);
}

// ------------------------------------------------------------------ sign-in through the hub (email, password, second step)
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const FLOW_S = 600;
const mac = (body: string) => createHmac('sha256', env.sessionSecret()).update(`staff-app-flow:${body}`).digest('base64url');
/** The half-done sign-in the phone holds between the two steps: the hub's ticket and our nonce, signed, 10 minutes. */
export function sealFlow(ticket: string, nonce: string, nowS = Math.floor(Date.now() / 1000)): string {
  const body = Buffer.from(JSON.stringify({ t: ticket, n: nonce, e: nowS + FLOW_S })).toString('base64url');
  return `${body}.${mac(body)}`;
}
export function openFlow(v: unknown, nowS = Math.floor(Date.now() / 1000)): { ticket: string; nonce: string } | null {
  if (typeof v !== 'string' || v.length > 1200) return null;
  const [body, sig, extra] = v.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(body)); const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(body, 'base64url').toString()) as { t?: unknown; n?: unknown; e?: unknown };
    return typeof o.t === 'string' && typeof o.n === 'string' && typeof o.e === 'number' && o.e > nowS ? { ticket: o.t, nonce: o.n } : null;
  } catch { return null; }
}
// The hub's app sign-in (almash hub /internal/v1/sso/app/start and /verify, signed like /sso/exchange). Each refusal
// code of the hub, in plain words. Code `auth`: the half-done sign-in is over and the phone goes back to step one; the
// others keep it, so the person can try another code.
const DOWN = () => fail('The sign-in service did not answer. Try again in a moment.', 'refused', 503);
const START_WORDS: Record<string, { words: string; code: 'auth' | 'refused' | 'rate' | 'bad_request'; status: number }> = {
  bad_credentials: { words: 'That email and password do not match your Almash account, or the account is locked. Try again in 15 minutes if it keeps failing.', code: 'auth', status: 401 },
  rate_limited: { words: 'Too many tries. Try again within the hour.', code: 'rate', status: 429 },
  bad_request: { words: 'Enter your email and password.', code: 'bad_request', status: 400 }
};
const VERIFY_WORDS: Record<string, { words: string; code: 'auth' | 'refused' | 'rate' | 'bad_request'; status: number }> = {
  bad_code: { words: 'That code is not right. Try the newest code from your app.', code: 'refused', status: 401 },
  code_reused: { words: 'That code was already used. Wait for the next one.', code: 'refused', status: 401 },
  sign_in_ended: { words: 'Too many wrong codes. Start the sign-in again.', code: 'auth', status: 401 },
  bad_ticket: { words: 'The sign-in has ended. Start again.', code: 'auth', status: 401 },
  no_access: { words: 'This Almash account has no access to CleanGuys. Ask an Admin to add you.', code: 'auth', status: 403 },
  rate_limited: { words: 'Too many tries. Wait a minute and try again.', code: 'rate', status: 429 },
  bad_request: { words: 'Enter the code from your authenticator app, or a recovery code.', code: 'bad_request', status: 400 }
};
/** A hub refusal as our answer. 404: the hub has no app sign-in yet; another 401 or 403 (a key the hub does not know)
 *  or anything else is the service, never the person's details. */
const hubRefusal = (r: { status: number; code: string }, words: typeof START_WORDS) => {
  const w = Object.hasOwn(words, r.code) ? words[r.code] : undefined;
  if (w) return fail(w.words, w.code, w.status);
  if (r.status === 404) return fail('Staff sign-in in the app is not available yet. It needs the Almash hub update.', 'refused', 503);
  // the code was right but the hub could not finish (invalid_code, refused): only a new sign-in helps
  if (r.status === 403 && words === VERIFY_WORDS) return fail('Sign-in could not finish. Start again.', 'auth', 401);
  return DOWN();
};
export const ENROL = 'Set up your authenticator app on the Almash sign-in page on the web first. Then sign in here with the code it shows.';
/** The nonce the hub binds to the sign-in: 16 to 48 characters of A-Za-z0-9_- (the hub's rule). */
export const NONCE = /^[A-Za-z0-9_-]{16,48}$/;
let keys: HubKeys | null = null;
const hubKeys = () => (keys ??= new HubKeys(env.hubInternalUrl()));
const PROBLEM: Record<string, string> = {
  no_second_factor: 'Staff sign-in needs your second step. Turn it on in Almash, then sign in again.',
  unknown_role: 'Your Almash account has no CleanGuys role yet. Ask an Admin to add you.'
};

async function begin(body: unknown): Promise<Response> {
  const b = readSignIn(body); if (!b.ok) return fail(b.message, 'bad_request', 400);
  const nonce = rand();
  if (!NONCE.test(nonce)) return DOWN();
  let r: Awaited<ReturnType<typeof hubAsk<{ ticket?: unknown; second_step?: unknown }>>>;
  try { r = await hubAsk('/internal/v1/sso/app/start', { biz: env.slug, email: b.v.email, password: b.v.password, nonce }); }
  catch { return DOWN(); }
  // no authenticator yet: not a wrong answer but a step to do first, so the phone shows it as a message, not an error
  if (!r.ok && r.code === 'enrol_on_web') return done({ enrol: ENROL });
  if (!r.ok) return hubRefusal(r, START_WORDS);
  const d = r.data;
  if (typeof d?.ticket !== 'string' || !/^[A-Za-z0-9_-]{16,200}$/.test(d.ticket)) return DOWN();
  return done({ flow: sealFlow(d.ticket, nonce), second_step: typeof d.second_step === 'string' ? d.second_step.slice(0, 200) : 'Enter the code from your authenticator app, or a recovery code.' });
}

async function finish(body: unknown): Promise<Response> {
  const o = obj(body);
  const flow = openFlow(o.flow);
  if (!flow) return fail('That sign-in took too long. Start again.', 'auth', 401);
  // at most 10 codes for one sign-in, whatever address they come from
  if (!(await rateHit('m:staff-finish-ticket', await rateKeyOf(flow.ticket), 10, '1 hour'))) return fail('Too many tries for this sign-in. Start again.', 'rate', 429);
  // an authenticator code or a recovery code (the hub reads at most 64 characters)
  const code = typeof o.code === 'string' ? o.code.replace(/\s/g, '') : '';
  if (!/^[A-Za-z0-9-]{6,64}$/.test(code)) return fail('Enter the code from your authenticator app, or a recovery code.', 'bad_request', 400);
  let h: Awaited<ReturnType<typeof hubAsk<{ assertion?: unknown }>>>;
  try { h = await hubAsk('/internal/v1/sso/app/verify', { biz: env.slug, ticket: flow.ticket, code }); }
  catch { return DOWN(); }
  if (!h.ok) return hubRefusal(h, VERIFY_WORDS);
  const r = h.data;
  if (typeof r?.assertion !== 'string') return fail('That sign-in could not be confirmed. Start again.', 'auth', 401);
  // the same checks as the website's /sso/callback: signature, audience, age, nonce, second step, role, single use
  const v = await verifyAssertion(r.assertion, {
    slug: env.slug, nonce: flow.nonce, roles: Object.keys(ROLE_MAP), keys: hubKeys(), issuer: env.hubIssuer,
    jti: { remember: async (jti, expires) => (await server<{ fresh: boolean }>('sso_jti_remember', { jti, expires: expires.toISOString() })).fresh }
  });
  if (!v.ok) return fail(PROBLEM[v.reason] ?? 'That sign-in could not be confirmed. Start again.', 'auth', 401);
  const c = v.claims;
  const role = ROLE_MAP[c.role];
  if (!role) return fail(PROBLEM.unknown_role!, 'auth', 401);
  const entry = await server<{ refused?: boolean }>('staff_sync', { staff_id: c.sub, email: c.email, name: c.name, role, owner: c.owner, mv: c.mv, signed_in: true });
  if (entry?.refused) return fail('That sign-in could not be confirmed. Start again.', 'auth', 401);
  const token = newToken();
  const device = typeof o.device === 'string' ? o.device.trim().slice(0, 80) : '';
  const s = await server<{ expires_at: string; role: string; name: string }>('staff_app_session_start', { token_sha256: tokenHash(token), staff_id: c.sub, sid: c.sid, aal: c.aal, sfa: c.sfa, mv: c.mv, device });
  return done({ token, role: s.role, name: s.name, functions: [s.role], expires_at: s.expires_at });
}

// ------------------------------------------------------------------ reads: the pages' own door reads, by name
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
type Key = RegExp | 'int';
/** Every read the app may make: the door call and name the site page uses, and the only parameters it passes. */
export const READS: Record<string, { call: 'staff_read' | 'admin_read'; name: string; keys?: Record<string, Key> }> = {
  overview: { call: 'staff_read', name: 'overview' }, todos: { call: 'staff_read', name: 'todos' }, activity: { call: 'staff_read', name: 'activity' },
  alerts: { call: 'staff_read', name: 'alerts' }, whoami: { call: 'staff_read', name: 'whoami' },
  jobs: { call: 'staff_read', name: 'jobs', keys: { filter: /^(unscheduled|open|done|cancelled|all)$/, q: /^[^\u0000-\u001f]{0,80}$/ } },
  job: { call: 'staff_read', name: 'job', keys: { id: UUID } }, job_subs: { call: 'staff_read', name: 'job_subs', keys: { id: UUID } },
  quotes: { call: 'staff_read', name: 'quotes', keys: { status: /^(open|accepted|expired|declined|all)$/ } }, quote: { call: 'staff_read', name: 'quote', keys: { id: UUID } },
  leads: { call: 'staff_read', name: 'leads', keys: { who: /^(all|unassigned|mine)$/, status: /^(open|new|contacted|quoted|won|lost|all)$/ } }, lead: { call: 'staff_read', name: 'lead', keys: { id: UUID } },
  disputes: { call: 'staff_read', name: 'disputes' }, dispute_pack: { call: 'staff_read', name: 'dispute_pack', keys: { id: UUID } },
  subs: { call: 'staff_read', name: 'subs', keys: { filter: /^(all|applied|onboarding|active|paused)$/ } }, sub: { call: 'staff_read', name: 'sub', keys: { id: UUID } },
  start_checks: { call: 'staff_read', name: 'start_checks' },
  job_free_times: { call: 'staff_read', name: 'job_free_times', keys: { id: UUID, issue_id: UUID, fleet_id: UUID, date: DAY, start: /^\d{2}:\d{2}$/, end: /^\d{2}:\d{2}$/ } },
  photo_checks: { call: 'staff_read', name: 'photo_checks', keys: { days: 'int' } }, sched_board: { call: 'staff_read', name: 'sched_board', keys: { from: DAY } }, meetings: { call: 'staff_read', name: 'meetings', keys: { from: DAY } }, meeting_hours: { call: 'admin_read', name: 'meeting_hours' },
  payments: { call: 'staff_read', name: 'payments' }, bank_receipts: { call: 'staff_read', name: 'bank_receipts' }, sub_payouts: { call: 'staff_read', name: 'sub_payouts' },
  accounting: { call: 'staff_read', name: 'accounting', keys: { view: new RegExp(`^(${Object.keys(VIEWS).join('|')})$`), from: DAY, to: DAY, account: /^\d{4}$/ } },
  kpis: { call: 'staff_read', name: 'kpis', keys: { days: /^(7|30|90)$/ } }, tips: { call: 'staff_read', name: 'tips' }, reviews: { call: 'staff_read', name: 'reviews', keys: { max_stars: 'int' } },
  approvals: { call: 'staff_read', name: 'approvals' }, listings: { call: 'staff_read', name: 'listings' }, social: { call: 'staff_read', name: 'social', keys: { month: DAY } }, incidents: { call: 'staff_read', name: 'incidents' },
  promos: { call: 'admin_read', name: 'promos' },
  invoices_any: { call: 'staff_read', name: 'invoices_any' }, billing: { call: 'staff_read', name: 'billing' }, statements: { call: 'staff_read', name: 'statements', keys: { month: DAY, on: UUID } }, expenses: { call: 'staff_read', name: 'expenses' },
  crews: { call: 'staff_read', name: 'crews' }, referrals: { call: 'staff_read', name: 'referrals', keys: { id: UUID } }, crew_leads: { call: 'staff_read', name: 'crew_leads', keys: { id: UUID } }, gift_cards: { call: 'staff_read', name: 'gift_cards', keys: { q: /^[^\u0000-\u001f]{0,80}$/ } }
};
/** The parameters a read may carry: only its listed keys, each matching its rule; anything else is dropped. */
export function readParams(name: string, raw: unknown): Record<string, unknown> | null {
  const spec = READS[name]; if (!spec) return null;
  const p: Record<string, unknown> = {};
  for (const [k, rule] of Object.entries(spec.keys ?? {})) {
    const v = obj(raw)[k];
    if (v === undefined || v === null || v === '') continue;
    if (rule === 'int') { const n = Number(v); if (Number.isInteger(n) && n >= 0 && n <= 1000) p[k] = n; continue; }
    if (typeof v === 'string' && rule.test(v)) p[k] = v.trim();
  }
  return p;
}

// ------------------------------------------------------------------ actions: the pages' server actions, by name
type P = Record<string, unknown>;
const str = (p: P, k: string, n = 4000) => (typeof p[k] === 'string' ? (p[k] as string).slice(0, n) : typeof p[k] === 'number' ? String(p[k]) : '');
const v = (p: P, k: string, n = 300) => str(p, k, n).trim();
const on = (p: P, k: string) => p[k] === true || p[k] === 'on' || p[k] === 'true';
interface Act { call: DoorCall; name: string; params: (p: P) => P; done: string | ((p: P, r: unknown) => string); money?: 'grace' | 'refund' | 'gift'; returns?: 'id' }
const a = (call: DoorCall, name: string, params: (p: P) => P, done: Act['done'], more: Partial<Act> = {}): Act => ({ call, name, params, done, ...more });
const linesOf = (p: P) => (Array.isArray(p.lines) ? (p.lines as unknown[]) : []).slice(0, 30).map(obj)
  .map((l) => ({ label: v(l, 'label', 120), kind: v(l, 'kind', 20) || 'service', quantity: v(l, 'quantity', 20) || '1', unit: v(l, 'unit', 20), service_slug: v(l, 'service_slug', 60) }))
  .filter((l) => l.label || l.unit);
const invoiceLines = (p: P): Line[] => (Array.isArray(p.lines) ? (p.lines as unknown[]) : []).slice(0, 31).map(obj)
  .map((l) => ({ label: str(l, 'label', 300), quantity: str(l, 'quantity', 20) || '1', unit: str(l, 'unit', 20), taxed: str(l, 'taxed', 5) !== 'no' })).filter((l) => l.label.trim() || l.unit.trim());
const bill = (p: P): P => ({ request_key: v(p, 'request_key', 40), spent_on: v(p, 'spent_on', 10), vendor: str(p, 'vendor', 200), amount: str(p, 'amount', 20), tax: str(p, 'tax', 20), memo: str(p, 'memo', 400) });
/** Tell the client by email. An app from before this switch sends nothing, and tells as it always did. */
const tells = (p: Record<string, unknown>) => p.tell === undefined || on(p, 'tell');
/** Every action the app may run: the same door call, parameters and answer as the site's server action of that name
 *  (src/server/actions/staff.ts and subs-staff.ts). The database checks the role, the limits and the rule. */
export const ACTS: Record<string, Act> = {
  claimLead: a('staff_do', 'lead_claim', (p) => ({ id: v(p, 'id') }), 'This lead is yours.'),
  setLeadStatus: a('staff_do', 'lead_status', (p) => ({ id: v(p, 'id'), status: str(p, 'status'), next_step: str(p, 'next_step') }), 'Status saved.'),
  addLeadEmail: a('staff_do', 'lead_email_add', (p) => ({ id: v(p, 'id'), email: str(p, 'email') }), 'Saved.'),
  declineRequest: a('staff_do', 'quote_request_decline', (p) => ({ id: str(p, 'request_id'), message: str(p, 'message') }), (_, r) => declinedWords(r)),
  callDo: a('staff_do', 'meeting', (p) => ({ do: v(p, 'do', 10), id: v(p, 'id', 40), lead_id: v(p, 'lead_id', 40), fleet_id: v(p, 'fleet_id', 40), at: str(p, 'at'), reason: str(p, 'reason') }), (p, r) => callSaid(v(p, 'do', 10), r)),
  saveCallHours: a('admin_do', 'meeting_hours_save', (p) => hoursInput((k) => str(p, k), () => Object.keys(p).filter((k) => /^off_\d{4}-\d{2}-\d{2}$/.test(k) && on(p, k)).map((k) => k.slice(4))), (_, r) => hoursSaid(r)),
  sendFinishLink: a('staff_do', 'lead_finish_link', (p) => ({ id: v(p, 'id') }), 'Sent. Call them in two days if the request did not come.'),
  addLeadNote: a('staff_do', 'lead_note', (p) => ({ id: v(p, 'id'), body: str(p, 'body') }), 'Note saved.'),
  callResult: a('staff_do', 'lead_outcome', (p) => callTap({ get: (k) => p[k] }) ?? {}, 'Saved. The next step is set.'),
  closeTodo: a('staff_do', 'todo_close', (p) => ({ id: v(p, 'id') }), 'Done.'),
  quoteLead: a('staff_do', 'lead_quote', (p) => ({ id: v(p, 'id'), service: v(p, 'service', 60), property_type: v(p, 'property_type', 20) }), 'Draft made.', { returns: 'id' }),
  draftQuote: a('staff_do', 'quote_draft', (p) => ({ request_id: v(p, 'request_id') }), 'Draft made.', { returns: 'id' }),
  saveQuote: a('staff_do', 'quote_save', (p) => ({ id: v(p, 'id'), lines: linesOf(p), rush: on(p, 'rush'), code: str(p, 'code'), total: str(p, 'total'), note: str(p, 'note'), tell: tells(p) }), 'Saved. The totals are worked out again, and a quote that was sent is updated for the client.'),
  sendQuote: a('staff_do', 'quote_send', (p) => ({ id: v(p, 'id') }), 'Sent. The client has the quote by email.'),
  withdrawQuote: a('staff_do', 'quote_withdraw', (p) => ({ id: v(p, 'id'), reason: str(p, 'reason') }), 'Withdrawn. The client was told.'),
  reopenQuote: a('staff_do', 'quote_reopen', (p) => ({ id: v(p, 'id') }), 'Reopened as a draft.'),
  bookQuoteNow: a('staff_do', 'quote_book_now', (p) => ({ id: v(p, 'id'), reason: str(p, 'reason'), date: str(p, 'date') }), 'Booked. The job is on the Dispatch list.'),
  scheduleJob: a('staff_do', 'job_schedule', (p) => ({ id: str(p, 'job_id'), fleet_id: str(p, 'fleet_id'), date: str(p, 'date'), start: str(p, 'start'), end: str(p, 'end'), force: on(p, 'force'), force_reason: str(p, 'force_reason'), tell: tells(p) }), (p) => (tells(p) ? 'Scheduled. The client and the company have the date by email.' : 'Scheduled. The company has the date by email; the client was not emailed.')),
  repeatJob: a('staff_do', 'series_make', (p) => ({ id: str(p, 'job_id'), every_weeks: str(p, 'every_weeks'), until: str(p, 'until') }), 'The job repeats. The client was emailed; each visit is made ahead of time.'),
  setSeries: a('staff_do', 'series_status', (p) => ({ id: v(p, 'id'), status: str(p, 'status'), reason: str(p, 'reason') }), 'Saved.'),
  recordTip: a('staff_do', 'tip_record', (p) => ({ job_id: str(p, 'job_id'), amount: str(p, 'amount'), method: str(p, 'method'), note: str(p, 'note') }), 'Tip recorded and split.'),
  markTipsPaid: a('staff_do', 'tip_staff_paid', (p) => ({ staff_id: str(p, 'staff_id') }), 'Marked as paid with pay.'),
  markCommissionPaid: a('staff_do', 'commission_paid', (p) => ({ staff_id: str(p, 'staff_id', 40), cents: str(p, 'cents', 12) }), COMMISSION.paid),
  overrideTip: a('admin_do', 'tip_override', (p) => ({ id: v(p, 'id'), shares: [
    ...(str(p, 'crew') && Number(str(p, 'crew')) > 0 ? [{ kind: 'crew', fleet_id: str(p, 'crew_id'), amount: str(p, 'crew') }] : []),
    ...(str(p, 'sales') && Number(str(p, 'sales')) > 0 ? [{ kind: 'sales', staff_id: str(p, 'sales_id'), amount: str(p, 'sales') }] : []),
    ...(str(p, 'company') && Number(str(p, 'company')) > 0 ? [{ kind: 'company', amount: str(p, 'company') }] : [])] }), 'Split saved. Payouts follow the new split.'),
  // one's own receipt and a receipt added later always carry a file: they come through /staff/expense-file, which adds it
  sendExpense: a('staff_do', 'expense_send', (p) => ({ ...bill(p), paid_from: str(p, 'paid_from', 10) }), (_, r) => (obj(r).again ? 'This expense was sent already.' : 'Sent. Finance books it, and you hear it here.'), { money: 'grace' }),
  addExpense: a('staff_do', 'expense_add', (p) => { const by = str(p, 'paid_from', 50); return { ...bill(p), account: str(p, 'account', 10), repeats: str(p, 'repeats', 10), ...(by.startsWith('staff:') ? { paid_from: '2230', paid_by: by.slice(6) } : { paid_from: by }) }; },
    (_, r) => (obj(r).waits ? 'Sent. It is your own money, so another person books it.' : obj(r).again ? 'This expense is in the books already.' : 'Expense recorded in the books.'), { money: 'grace' }),
  addReceipt: a('staff_do', 'expense_receipt', (p) => ({ id: v(p, 'id', 40) }), 'Receipt saved.', { money: 'grace' }),
  decideExpense: a('staff_do', 'expense_decide', (p) => ({ id: v(p, 'id', 40), do: v(p, 'do', 10), account: str(p, 'account', 10), tax: str(p, 'tax', 20), answer: v(p, 'answer') }), (p) => (v(p, 'do') === 'book' ? 'Booked. The person who sent it is told.' : 'Declined. The person who sent it is told.'), { money: 'grace' }),
  reimburseExpense: a('staff_do', 'expense_reimburse', (p) => ({ id: v(p, 'id', 40), do: v(p, 'do', 10), from: v(p, 'from', 10), on: v(p, 'on', 10) }), (p) => (v(p, 'do') === 'undo' ? 'Undone. It is owed again.' : 'Recorded as paid back. The person is told.'), { money: 'grace' }),
  // invoices to anyone, billing of repeat visits, statements of crew companies (actions/money.ts)
  writeInvoice: a('staff_do', 'invoice_write', (p) => ({ request_key: v(p, 'request_key', 40), name: str(p, 'name', 200), company: str(p, 'company', 200), email: str(p, 'email', 200), address: str(p, 'address', 400), title: str(p, 'title', 300), due_date: v(p, 'due_date', 10), note: str(p, 'note', 1100), lines: invoiceLines(p) }),
    (_, r) => (obj(r).again ? `Invoice ${String(obj(r).number)} was sent already.` : `Invoice ${String(obj(r).number)} of ${dollars(Number(obj(r).amount_cents))} is made. The email with its pay link leaves within a minute.`), { money: 'grace' }),
  voidInvoice: a('staff_do', 'invoice_void', (p) => ({ id: v(p, 'id', 40), reason: v(p, 'reason') }), 'Cancelled. The client is told by email.', { money: 'grace' }),
  remindInvoice: a('staff_do', 'invoice_remind', (p) => ({ id: v(p, 'id', 40) }), 'The reminder is on its way by email.', { money: 'grace' }),
  refundInvoice: a('staff_do', 'refund_ask', (p) => ({ invoice_id: v(p, 'invoice_id', 40), payment_id: v(p, 'payment_id', 40), amount: str(p, 'amount', 20), reason: v(p, 'reason') }), (_, r) => (obj(r).returned ? 'The money is back on the gift card. The client gets an email.' : 'Refund asked. {waiting}'), { money: 'refund' }),
  saveBilling: a('staff_do', 'billing_save', (p) => ({ series_id: v(p, 'series_id', 40), bill: v(p, 'bill', 10), month_day: v(p, 'month_day', 4), due_days: v(p, 'due_days', 4), auto_charge: str(p, 'auto_charge', 5) === 'yes' }), 'Saved.', { money: 'grace' }),
  setBilling: a('staff_do', 'billing_set', (p) => ({ id: v(p, 'id', 40), status: v(p, 'status', 10) }), (p) => (v(p, 'status') === 'paused' ? 'Paused. No invoice is made by itself until you start it again.' : v(p, 'status') === 'ended' ? 'Ended. Visits that are not on an invoice yet are invoiced by hand.' : 'Started.'), { money: 'grace' }),
  cardOff: a('staff_do', 'card_off', (p) => ({ id: v(p, 'id', 40) }), 'The card is off. The client is told by email.', { money: 'grace' }),
  redoStatement: a('staff_do', 'statement_redo', (p) => ({ id: v(p, 'id', 40) }), 'Worked out again.', { money: 'grace' }),
  approveStatement: a('staff_do', 'statement_approve', (p) => ({ id: v(p, 'id', 40), closing_cents: Number(str(p, 'closing_cents', 20)), note: str(p, 'note', 500) }), 'Approved. The company sees it in its portal and gets the email.', { money: 'grace' }),
  postEntry: a('staff_do', 'ledger_entry', (p) => {
    const o: Record<string, string> = {};
    for (const k of ['action', 'id', 'posted_on', 'memo', 'ref']) o[k] = str(p, k, 300);
    for (let i = 1; i <= 8; i++) for (const k of ['account', 'debit', 'credit']) o[`${k}_${i}`] = str(p, `${k}_${i}`, 20);
    return o;
  }, (p) => (p.action === 'reverse' ? 'Reversed with a new entry.' : 'Posted.')),
  closeMonth: a('staff_do', 'ledger_period', (p) => ({ month: str(p, 'month'), action: str(p, 'action') }), (p) => (str(p, 'action') === 'reopen' ? 'Reopened.' : 'Closed.')),
  addJobNote: a('staff_do', 'job_note', (p) => ({ id: str(p, 'job_id'), body: str(p, 'body') }), 'Note saved. The company sees it on the job.'),
  makeInvoice: a('staff_do', 'invoice_make', (p) => ({ job_id: str(p, 'job_id') }), 'Invoice made and emailed to the client.'),
  addCharge: a('staff_do', 'job_charge_add', (p) => ({ job_id: str(p, 'job_id'), label: str(p, 'label'), amount: str(p, 'amount'), kind: str(p, 'kind') === 'less' ? 'less' : 'extra', tell: tells(p) }), (p) => `Price changed. ${tells(p) ? 'The client was told in one email.' : 'The client was not emailed.'}`),
  saveJobAddress: a('staff_do', 'job_address', (p) => ({ job_id: str(p, 'job_id'), line1: str(p, 'line1'), city: str(p, 'city'), postal: str(p, 'postal') }), 'Saved.'),
  tellJob: a('staff_do', 'job_tell', (p) => ({ job_id: str(p, 'job_id') }), 'Emailed to the client.'),
  keepCredit: a('staff_do', 'paid_over_keep', (p) => ({ job_id: str(p, 'job_id'), amount: str(p, 'amount'), note: str(p, 'note') }), 'Recorded as credit. It shows on this job.', { money: 'grace' }),
  endCredit: a('staff_do', 'paid_over_keep_end', (p) => ({ job_id: str(p, 'job_id'), id: str(p, 'id'), note: str(p, 'note') }), 'The credit ended. What is still too much is a To do again.', { money: 'grace' }),
  gaveBack: a('staff_do', 'refund_hand_done', (p) => ({ job_id: str(p, 'job_id'), amount: str(p, 'amount') }), 'Recorded. The client has a receipt by email.', { money: 'grace' }),
  answerChange: a('staff_do', 'job_change_decide', (p) => ({ id: v(p, 'id'), approve: str(p, 'answer') === 'approve', answer: str(p, 'note'), force: on(p, 'force'), force_reason: str(p, 'force_reason') }), 'Answered. The client was emailed.'),
  fixStep: a('staff_do', 'job_step_fix', (p) => ({ id: str(p, 'job_id'), to: str(p, 'to'), at: str(p, 'date') ? `${str(p, 'date')}T${str(p, 'time') || '12:00'}` : '', reason: str(p, 'reason'), tell: on(p, 'tell') }), (_, r) => stepSaid(r)),
  holdFiles: a('staff_do', 'file_hold', (p) => ({ job_id: str(p, 'job_id'), reason: str(p, 'reason') }), 'On hold. The files of this job stay until an Admin ends it.'),
  proposeDate: a('staff_do', 'job_date_propose', (p) => ({ job_id: str(p, 'job_id'), date: str(p, 'date'), note: str(p, 'note') }), 'Sent. The client answers from the email. The booked day stays until they say yes.'),
  withdrawDate: a('staff_do', 'job_date_withdraw', (p) => ({ job_id: str(p, 'job_id') }), 'Taken back. The booked day stays.'),
  cancelJobStaff: a('staff_do', 'job_cancel', (p) => ({ id: str(p, 'job_id'), reason: str(p, 'reason') }), 'Cancelled. The client was told and any refund is on Approvals.'),
  askRefund: a('staff_do', 'refund_ask', (p) => ({ job_id: str(p, 'job_id'), payment_id: str(p, 'payment_id'), amount: str(p, 'amount'), reason: str(p, 'reason') }), 'Refund asked. {waiting}', { money: 'refund' }),
  decideRefund: a('staff_do', 'refund_decide', (p) => ({ id: v(p, 'id'), approve: str(p, 'answer') === 'approve', amount: str(p, 'amount') }), 'Saved.', { money: 'refund' }),
  sentByEtransfer: a('staff_do', 'refund_etransfer', (p) => ({ id: v(p, 'id') }), 'Recorded. The client has a receipt by email.', { money: 'grace' }),
  retryRefund: a('staff_do', 'refund_retry', (p) => ({ id: v(p, 'id') }), 'Saved.', { money: 'refund' }),
  recordPayment: a('staff_do', 'payment_manual', (p) => ({ job_id: str(p, 'job_id'), quote_id: str(p, 'quote_id'), invoice_id: str(p, 'invoice_id'), amount: str(p, 'amount'), method: str(p, 'method'), note: str(p, 'note'), anyway: on(p, 'anyway') }), 'Payment recorded and a receipt emailed.', { money: 'grace' }),
  settleETransfer: a('staff_do', 'bank_receipt_settle', (p) => ({ id: v(p, 'id', 40), do: v(p, 'do', 10), item: v(p, 'item', 60), note: v(p, 'note', 500) }), (p) => (v(p, 'do') === 'record' ? 'Recorded. The client gets a receipt by email.' : 'Put aside. Nothing was recorded.'), { money: 'grace' }),
  switchETransfer: a('staff_do', 'bank_receipt_switch', (p) => ({ on: on(p, 'on') }), (p) => (on(p, 'on') ? 'Proven e-Transfers are recorded by themselves now.' : 'Every e-Transfer waits for a person now.'), { money: 'grace' }),
  fixPayment: a('staff_do', 'payment_fix', (p) => ({ payment_id: v(p, 'payment_id', 40), do: v(p, 'do', 10), amount: v(p, 'amount', 20), to: v(p, 'to', 40), reason: v(p, 'reason'), anyway: on(p, 'anyway') }), 'Put right. The client was told by email.', { money: 'grace' }),
  declineETransfer: a('staff_do', 'etransfer_declined', (p) => ({ job_id: v(p, 'job_id', 40), ref: v(p, 'ref', 40), reason: v(p, 'reason') }), 'The client was told, with what is still to pay.', { money: 'grace' }),
  savePromo: a('admin_do', 'promo_save', (p) => ({ code: str(p, 'code'), label: str(p, 'label'), percent: str(p, 'percent'), amount: str(p, 'amount'), starts_on: str(p, 'starts_on'), ends_on: str(p, 'ends_on'), max_uses: str(p, 'max_uses'), active: p.active !== 'off' }), 'Code saved.'),
  addFee: a('staff_do', 'job_fee_add', (p) => ({ job_id: str(p, 'job_id'), kind: str(p, 'kind'), amount: str(p, 'amount'), minutes: str(p, 'minutes'), note: str(p, 'note') }), 'Fee added. It is billed once its evidence is attached.'),
  removeFee: a('staff_do', 'job_fee_remove', (p) => ({ charge_id: str(p, 'charge_id') }), 'Fee removed.'),
  attachEvidence: a('staff_do', 'fee_evidence_attach', (p) => ({ ...(str(p, 'claim_id') ? { claim_id: str(p, 'claim_id') } : { charge_id: str(p, 'charge_id') }), keys: p.keys, note: str(p, 'note'), all_job_photos: on(p, 'all_job_photos') ? 'true' : '' }), 'Evidence saved.'),
  overrideEvidence: a('admin_do', 'fee_evidence_override', (p) => ({ charge_id: str(p, 'charge_id'), reason: str(p, 'reason') }), 'Overridden. The reason is in the audit log.'),
  openClaim: a('staff_do', 'damage_claim_open', (p) => ({ job_id: str(p, 'job_id'), description: str(p, 'description'), reported_by: str(p, 'reported_by'), amount: str(p, 'amount') }), 'Claim opened. Add its photos, then decide it.'),
  decideClaim: a('staff_do', 'damage_claim_decide', (p) => ({ id: v(p, 'id'), liable: str(p, 'liable'), amount: str(p, 'amount'), resolution: str(p, 'resolution'), ...(str(p, 'override_reason') ? { override_reason: str(p, 'override_reason') } : {}) }), 'Claim decided.'),
  openDispute: a('staff_do', 'dispute_case_open', (p) => ({ job_id: str(p, 'job_id'), variant: str(p, 'variant'), reason: str(p, 'reason'), amount: str(p, 'amount'), due: str(p, 'due') }), 'Dispute opened.', { returns: 'id' }),
  setDispute: a('staff_do', 'dispute_case_set', (p) => ({ id: v(p, 'id'), ...(str(p, 'status') ? { status: str(p, 'status') } : {}), ...('notes' in p ? { notes: str(p, 'notes') } : {}) }), 'Saved.'),
  releaseLead: a('staff_do', 'inbox_do', (p) => ({ do: 'release', c: `lead:${v(p, 'id', 40)}` }), 'Given back. Everybody can take it now.'),
  skipLeadCall: a('staff_do', 'lead_call_skip', (p) => ({ id: v(p, 'id', 40), why: str(p, 'why', 301) }), 'Saved. You can write to them now.'),
  mergeLead: a('staff_do', 'lead_merge', (p) => ({ id: v(p, 'id'), ...(str(p, 'into') ? { into: str(p, 'into') } : {}) }), 'Merged.', { returns: 'id' }),
  referLeadAsSub: a('staff_do', 'lead_refer_sub', (p) => ({ id: v(p, 'id') }), 'Sent. They have the application by email with their details filled in.'),
  draftListing: a('staff_do', 'listing_draft', (p) => ({ service: str(p, 'service'), audience: str(p, 'audience'), channel: str(p, 'channel'), area: str(p, 'area') }), 'Draft written. Copy it to the site, then paste the live address here.'),
  saveListing: a('staff_do', 'listing_save', (p) => ({ id: v(p, 'id'), ...('title' in p ? { title: str(p, 'title'), body: str(p, 'body', 4000) } : {}), ...(str(p, 'status') ? { status: str(p, 'status'), posted_url: str(p, 'posted_url') } : {}) }), 'Saved.'),
  decideSocial: a('staff_do', 'social_decide', (p) => ({ id: v(p, 'id'), do: v(p, 'do', 20), ...(v(p, 'do') === 'save' ? { caption: str(p, 'caption', 2200) } : {}), ...(v(p, 'do') === 'posted' ? { url: v(p, 'url') } : {}) }), 'Saved.'),
  answerDataCheck: a('staff_do', 'data_check_answer', (p) => ({ key: str(p, 'key'), subject_id: str(p, 'subject_id'), answer: str(p, 'answer'), reason: str(p, 'reason') }), 'Saved.'),
  remindDataCheck: a('staff_do', 'data_check_remind', (p) => ({ subject_id: str(p, 'subject_id') }), 'Reminder sent to the company.'),
  // subs-staff.ts
  decideSub: a('staff_do', 'sub_decide', (p) => ({ id: v(p, 'id', 40), approve: v(p, 'decision') === 'approve', reason: v(p, 'reason', 500) }), (p) => (v(p, 'decision') === 'approve' ? 'Approved. The company is emailed to set up its account.' : 'Declined. The company is emailed the reason.')),
  reviewDocument: a('staff_do', 'sub_document_review', (p) => ({ id: v(p, 'id', 40), approve: v(p, 'decision') === 'approve', note: v(p, 'note', 500) }), (p) => (v(p, 'decision') === 'approve' ? 'Approved.' : 'Sent back with your note.')),
  setSubStatus: a('staff_do', 'sub_status', (p) => ({ id: v(p, 'id', 40), status: v(p, 'status', 20), reason: v(p, 'reason', 300) }), 'Saved. The company is told.'),
  firstCrew: a('admin_do', 'crew_first', (p) => ({ id: v(p, 'id', 40), on: v(p, 'on', 5) === 'true' }), (p) => (v(p, 'on', 5) === 'true' ? 'Saved. It gets each new job it can do.' : 'Saved. Dispatch offer new jobs by hand again.')),
  savePayTerms: a('admin_do', 'sub_pay_terms_set', (p) => payParams((k, n) => (p[k] === true ? 'true' : v(p, k, n))), PAY.saved),
  nudgeCrew: a('staff_do', 'crew_step_nudge', (p) => ({ id: v(p, 'id', 40) }), 'Reminder sent.'),
  offerJob: a('staff_do', 'job_offer', (p) => ({ id: v(p, 'job_id', 40), mode: v(p, 'mode', 20), payout: v(p, 'payout', 20), fleet_ids: v(p, 'mode', 20) === 'assigned' && v(p, 'fleet_id', 40) ? [v(p, 'fleet_id', 40)] : [] }),
    (p) => (v(p, 'mode', 20) === 'assigned' ? 'Offered to that company. It is told by email, and by text when the job is soon.' : 'Offered to every matching company. The first to accept takes it.')),
  withdrawJob: a('staff_do', 'job_offer_withdraw', (p) => ({ id: v(p, 'job_id', 40), reason: v(p, 'reason', 300) }), 'Taken back.'),
  rateJob: a('staff_do', 'sub_rate', (p) => ({ id: v(p, 'job_id', 40), stars: v(p, 'stars', 1), note: v(p, 'note', 1000) }), 'Rating saved.'),
  flagSub: a('staff_do', 'sub_flag', (p) => ({ fleet_id: v(p, 'fleet_id', 40) || null, job_id: v(p, 'job_id', 40) || null, kind: v(p, 'kind', 20), severity: v(p, 'severity', 10), note: v(p, 'note', 1000) }), 'Flag recorded. The company is told.'),
  closeFlag: a('staff_do', 'sub_flag_close', (p) => ({ id: v(p, 'id', 40), answer: v(p, 'answer', 1000) }), 'Flag closed.'),
  answerIssue: a('staff_do', 'job_issue_close', (p) => ({ id: v(p, 'id', 40), answer: v(p, 'answer', 1000) }), 'Answer sent.'),
  // referral partners, gift cards and the problems clients report (referrals.ts and client-desk.ts)
  addReferralPartner: a('staff_do', 'referral_add', (p) => ({ name: v(p, 'name', 120), email: v(p, 'email', 200), phone: v(p, 'phone', 40), kind: v(p, 'kind', 20) }), 'Added. The link and the code are on the way by email.'),
  changeReferralPartner: a('staff_do', 'referral_change', (p) => ({ id: v(p, 'id', 40), do: v(p, 'do', 10) }), (p) => (v(p, 'do', 10) === 'new_link' ? 'Sent. The old private link no longer works.' : v(p, 'do', 10) === 'pause' ? 'Paused. The code brings no new leads.' : 'The code works again.')),
  prepareReferralPayout: a('staff_do', 'referral_payout', (p) => ({ id: v(p, 'id', 40), cents: Number(v(p, 'cents', 12)) }), (p) => (v(p, 'kind', 20) === 'crew_finder' ? 'Prepared. An Admin approves it before it goes.' : 'Prepared. It is sent after the hold days.'), { money: 'grace' }),
  approveFinderPayout: a('admin_do', 'payout_release', (p) => ({ id: v(p, 'id', 40) }), 'Approved. It goes out like every payout.', { money: 'grace' }),
  cancelFinderPayout: a('admin_do', 'payout_cancel', (p) => ({ id: v(p, 'id', 40), reason: v(p, 'reason') }), 'Cancelled. The fee stays owed.', { money: 'grace' }),
  crewLeadDo: a('staff_do', 'crew_lead_do', (p) => ({ id: v(p, 'id', 40), do: v(p, 'do', 10), ...(v(p, 'do') === 'join' ? { fleet_id: v(p, 'fleet_id', 40) } : {}), ...(v(p, 'do') === 'close' ? { why: v(p, 'why') } : {}) }), (p) => CREW_LEAD_DONE[v(p, 'do', 10)] ?? 'Saved.'),
  tagReferral: a('staff_do', 'referral_lead', (p) => ({ id: v(p, 'id', 40), code: v(p, 'code', 12) }), 'Saved.'),
  giveGift: a('staff_do', 'gift_free', (p) => ({ amount: v(p, 'amount', 12), to_name: v(p, 'to_name', 120), to_email: v(p, 'to_email', 200), message: v(p, 'message', 400), send_on: v(p, 'send_on', 10), reason: v(p, 'reason') }), 'Done. The gift card goes out by email.', { money: 'grace' }),
  giftPaidByHand: a('staff_do', 'gift_mark_paid', (p) => ({ id: v(p, 'id', 40), method: v(p, 'method', 20), note: v(p, 'note') }), 'Recorded. The gift card goes out by email.', { money: 'grace' }),
  sendGiftAgain: a('staff_do', 'gift_resend', (p) => ({ id: v(p, 'id', 40), to_email: v(p, 'to_email', 200) }), 'Sent again.'),
  voidGift: a('staff_do', 'gift_void', (p) => ({ id: v(p, 'id', 40), reason: v(p, 'reason') }), 'Voided. The code does not work any more.', { money: 'grace' }),
  giveBackGift: a('staff_do', 'gift_give_back', (p) => ({ id: v(p, 'id', 40) }), 'Recorded as given back.', { money: 'gift' }),
  bookVisit: a('staff_do', 'problem_visit', (p) => ({ id: v(p, 'id', 40), date: v(p, 'date', 10), start: v(p, 'start', 5), end: v(p, 'end', 5), fleet_id: v(p, 'fleet_id', 40), force: on(p, 'force'), force_reason: v(p, 'force_reason', 300) }), 'Booked. The client and the crew have the date by email. Nothing is charged.'),
  // an app from before the commission sends no amounts: it still approves every payout that earns nobody a commission
  decidePayout: a('staff_do', 'sub_payout_decide', (p) => ({ id: v(p, 'id', 40), decision: v(p, 'decision', 10), note: v(p, 'note', 300), ...(p.cents === undefined ? {} : { cents: str(p, 'cents', 12), commission_cents: str(p, 'commission_cents', 12) }) }), (p) => (v(p, 'decision', 10) === 'approve' ? 'Approved. It is sent after the hold days.' : 'Saved.'))
};

const GRACE = 'Money actions wait until the sign-in service answers again.';
const GRACE_ADMIN = 'Admin changes wait until the sign-in service answers again.';

/** What the person confirms before a money action runs (confirm.ts): the amount now, from the form or the database. */
type Ask = { value: string; words: string } | Response;
const typed = (p: P, words: (d: string) => string): Ask => {
  const c = typedCents(p.amount);
  return c === null ? fail('Write the amount in dollars, like 25.00.', 'bad_request', 400) : { value: echo(c), words: words(dollars(c)) };
};
/** A gift card as the desk shows it now, by the number on the row that was pressed. */
const giftNow = async (me: AppStaff, p: P, words: (g: { amount: string; left: string; number: string }) => string, cents: 'amount_cents' | 'balance_cents'): Promise<Ask> => {
  const d = await door<{ rows: Array<{ id: string; number: string; amount_cents: number; balance_cents: number }> }>(me, 'staff_read', 'gift_cards', { q: v(p, 'number', 80) });
  const g = d.rows.find((x) => x.id === v(p, 'id', 40));
  return g ? { value: echo(g[cents]), words: words({ amount: dollars(g.amount_cents), left: dollars(g.balance_cents), number: g.number }) } : fail('That gift card was not found.', 'not_found', 404);
};
/** An invoice that is not one job's, as the page shows it now. */
interface AnyInvoice { id: string; number: string; amount_cents: number; left_cents: number; payments: Array<{ id: string; amount_cents: number; can_fix: boolean }> }
const anyInvoice = async (me: AppStaff, id: string) => (await door<{ invoices: AnyInvoice[] }>(me, 'staff_read', 'invoices_any')).invoices.find((x) => x.id === id);
export const CONFIRMS: Record<string, (me: AppStaff, p: P) => Promise<Ask>> = {
  askRefund: async (_me, p) => typed(p, (d) => `Ask for a refund of ${d} to the client?`),
  refundInvoice: async (_me, p) => typed(p, (d) => `Ask for a refund of ${d} to the client?`),
  writeInvoice: async (me, p) => {
    const { tax_bp } = await door<{ tax_bp: number }>(me, 'staff_read', 'invoices_any');
    const t = totals(invoiceLines(p), tax_bp);
    return t.total > 0 ? { value: echo(t.total), words: `Send an invoice of ${dollars(t.total)} (${dollars(t.net)} and ${dollars(t.tax)} HST) to ${v(p, 'email', 200) || 'the client'}? The email with the pay link leaves within a minute.` }
      : fail('Add a line with its price. The total must be above zero.', 'bad_request', 400);
  },
  voidInvoice: async (me, p) => {
    const i = await anyInvoice(me, v(p, 'id', 40));
    return i ? { value: echo(i.amount_cents), words: `Cancel invoice ${i.number} of ${dollars(i.amount_cents)}? The client is told by email.` } : fail('That invoice was not found.', 'not_found', 404);
  },
  approveStatement: async (me, p) => {
    const d = UUID.test(v(p, 'id', 40)) ? await door<{ statements: Array<{ id: string; company: string; month: string; closing_cents: number; status: string }> }>(me, 'staff_read', 'statements', { on: v(p, 'id', 40) }) : null;
    const s = d?.statements.find((x) => x.id === v(p, 'id', 40) && x.status === 'draft'); if (!s) return fail('That statement does not wait for approval.', 'not_found', 404);
    if (String(s.closing_cents) !== str(p, 'closing_cents', 20)) return fail('The statement changed. Pull down, read it again, then approve.', 'refused', 409);
    return { value: echo(s.closing_cents), words: `Approve the ${monthName(s.month)} statement of ${s.company} with ${s.closing_cents < 0 ? 'minus ' : ''}${dollars(Math.abs(s.closing_cents))} carried forward? The company gets the email.` };
  },
  reimburseExpense: async (me, p) => {
    const e = (await door<{ expenses: Array<{ id: string; amount_cents: number; paid_by: string | null; can_reimburse: boolean; can_undo: boolean }> }>(me, 'staff_read', 'expenses')).expenses.find((x) => x.id === v(p, 'id', 40));
    const undo = v(p, 'do') === 'undo';
    if (!e || !(undo ? e.can_undo : e.can_reimburse)) return fail('That expense is not waiting to be paid back.', 'not_found', 404);
    const who = e.paid_by ?? 'the person who paid';
    return { value: echo(e.amount_cents), words: undo ? `Write down that ${dollars(e.amount_cents)} was not paid back to ${who}?` : `Record that you paid ${dollars(e.amount_cents)} back to ${who}? No money moves from here.` };
  },
  recordPayment: async (_me, p) => typed(p, (d) => `Record a payment of ${d}? The client gets a receipt by email.`),
  settleETransfer: async (me, p) => {
    const d = await door<{ waiting: Array<{ id: string; amount_cents: number }>; open: Array<{ item: string; number: string }> }>(me, 'staff_read', 'bank_receipts');
    const r = d.waiting.find((x) => x.id === v(p, 'id', 40)); if (!r) return fail('That e-Transfer is settled already.', 'not_found', 404);
    if (v(p, 'do') !== 'record') return { value: echo(r.amount_cents), words: `Put the e-Transfer of ${dollars(r.amount_cents)} aside? Nothing is recorded.` };
    const o = d.open.find((x) => x.item === v(p, 'item', 60)); if (!o) return fail('Choose an amount that is still owed.', 'bad_request', 400);
    return { value: echo(r.amount_cents), words: `Record ${dollars(r.amount_cents)} on ${o.number}? The client gets a receipt by email.` };
  },
  fixPayment: async (me, p) => {
    type Fix = { id: string; amount_cents: number; can_fix: boolean };
    // a payment on a quote with no job is on Payments only; one on an invoice to anyone is on that invoice
    const all = v(p, 'invoice_id', 40) ? (await anyInvoice(me, v(p, 'invoice_id', 40)))?.payments ?? [] : v(p, 'job_id', 40) ? (await door<{ money: { payments: Fix[] } }>(me, 'staff_read', 'job', { id: v(p, 'job_id', 40) })).money.payments : (await door<{ loose: Fix[] }>(me, 'staff_read', 'bank_receipts')).loose;
    const y = all.find((x) => x.id === v(p, 'payment_id', 40) && x.can_fix); if (!y) return fail('That payment cannot be put right here.', 'not_found', 404);
    if (v(p, 'do') === 'amount') return typed(p, (to) => `Change the payment of ${dollars(y.amount_cents)} to ${to}? The client gets one email.`);
    if (v(p, 'do') === 'split') return typed(p, (part) => `Move ${part} of the ${dollars(y.amount_cents)} to ${v(p, 'to', 40)}? Both clients get an email.`);
    const words = { move: `Move ${dollars(y.amount_cents)} to ${v(p, 'to', 40)}? Both clients get an email.`, gave_back: `Write down that ${dollars(y.amount_cents)} went back to the client? They get an email.`, take_back: `Take back the payment of ${dollars(y.amount_cents)}? The client owes it again and gets an email.` }[v(p, 'do')];
    return words ? { value: echo(y.amount_cents), words } : fail('Choose what to do.', 'bad_request', 400);
  },
  decideRefund: async (me, p) => {
    const rows = await door<Array<{ id: string; amount_cents: number; status: string }>>(me, 'staff_read', 'approvals', {});
    const a = (Array.isArray(rows) ? rows : []).find((x) => x.id === v(p, 'id') && x.status === 'waiting');
    if (!a) return fail('That refund is not waiting for a decision.', 'not_found', 404);
    const d = dollars(a.amount_cents);
    return { value: echo(a.amount_cents), words: str(p, 'answer') === 'approve' ? `Approve and send the refund of ${d}?` : `Decline the refund of ${d}?` };
  },
  retryRefund: async (me, p) => {
    const rows = await door<Array<{ id: string; amount_cents: number; status: string }>>(me, 'staff_read', 'approvals', {});
    const a = (Array.isArray(rows) ? rows : []).find((x) => x.id === v(p, 'id') && x.status === 'approved');
    if (!a) return fail('That refund already has its answer.', 'not_found', 404);
    return { value: echo(a.amount_cents), words: `Check the refund of ${dollars(a.amount_cents)} again? It is sent only if it was not sent before.` };
  },
  prepareReferralPayout: async (me, p) => {
    const d = UUID.test(v(p, 'id')) ? await door<{ one: { name: string; owed_cents: number } | null }>(me, 'staff_read', 'referrals', { id: v(p, 'id') }) : null;
    if (!d?.one) return fail('That partner was not found.', 'not_found', 404);
    return { value: echo(d.one.owed_cents), words: `Prepare a payout of ${dollars(d.one.owed_cents)} to ${d.one.name}?` };
  },
  approveFinderPayout: async (me, p) => {
    const d = UUID.test(v(p, 'partner')) ? await door<{ one: { name: string; payouts: Array<{ id: string; cents: number; status: string }> } | null }>(me, 'staff_read', 'referrals', { id: v(p, 'partner') }) : null;
    const y = d?.one?.payouts.find((x) => x.id === v(p, 'id') && x.status === 'held');
    return y ? { value: echo(y.cents), words: `Approve the payout of ${dollars(y.cents)} to ${d!.one!.name}?` } : fail('That payout is not waiting for an answer.', 'not_found', 404);
  },
  giveGift: async (_me, p) => typed(p, (d) => `Give a free gift card of ${d}? It goes out by email.`),
  giftPaidByHand: (me, p) => giftNow(me, p, (g) => `Record ${g.amount} as paid for gift card ${g.number}? The card goes out by email.`, 'amount_cents'),
  voidGift: (me, p) => giftNow(me, p, (g) => `Void gift card ${g.number}? ${g.left} is left on it and the code stops working.`, 'balance_cents'),
  giveBackGift: (me, p) => giftNow(me, p, (g) => `Give ${g.left} back to the buyer of gift card ${g.number}?`, 'balance_cents'),
  bookQuoteNow: async (me, p) => {
    const q = UUID.test(v(p, 'id')) ? await door<{ total_cents?: number } | null>(me, 'staff_read', 'quote', { id: v(p, 'id') }) : null;
    if (!q) return fail('That quote was not found.', 'not_found', 404);
    return { value: echo(Number(q.total_cents) || 0), words: `Book this quote of ${dollars(Number(q.total_cents) || 0)} without the client's signature?` };
  }
};
/** Photos sent by the app (base64 JPEG or PNG), each read from its bytes and stored under a key the server makes. */
async function evidenceKeys(photos: unknown, jobId: string): Promise<{ ok: true; keys: string[] } | { ok: false; message: string }> {
  if (!UUID.test(jobId)) return { ok: false, message: 'That job was not found.' };
  const keys: string[] = [];
  const list = (Array.isArray(photos) ? photos : []).filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 8);
  if (list.some((x) => x.length > 14_000_000) || list.reduce((t, x) => t + x.length, 0) > 40_000_000) return { ok: false, message: 'The photos are too large. Send fewer or smaller photos.' };
  for (const b64 of list) {
    const saved = await storeFile(new File([Buffer.from(b64, 'base64')], 'photo'), `evidence/${jobId}`, 'photo');
    if (!saved.ok) return saved;
    keys.push(saved.key);
  }
  return { ok: true, keys };
}

/** The actions that carry a receipt; its file comes through /staff/expense-file and never as a key the phone names. */
const RECEIPT = new Set(['sendExpense', 'addExpense', 'addReceipt']);
async function act(me: AppStaff, name: string, raw: unknown, file: StoredReceipt | null = null): Promise<Response> {
  const spec = Object.hasOwn(ACTS, name) ? ACTS[name] : undefined;
  if (!spec) return fail('Not found.', 'not_found', 404);
  const p = obj(raw);
  if (me.grace && spec.money) return fail(GRACE, 'refused', 503);
  if (me.grace && spec.call === 'admin_do') return fail(GRACE_ADMIN, 'refused', 503);
  // evidence photos come only through /staff/evidence, which checks the fee or claim before it stores them
  if (name === 'attachEvidence') return fail('Not found.', 'not_found', 404);
  const ask = Object.hasOwn(CONFIRMS, name) ? await CONFIRMS[name]!(me, p) : null;
  if (ask instanceof Response) return ask;
  if (ask) { const stop = await confirmStep({ action: name, staff: me.id, params: p, value: ask.value, words: ask.words }); if (stop) return stop; }
  if (spec.money === 'gift') { const out = await giveBackGiftCard(me, v(p, 'id', 40)); return out.ok ? done({ message: out.message }) : fail(out.message, 'refused', 502); }
  const r = await door<Record<string, unknown> | null>(me, spec.call, spec.name as DoorNames[typeof spec.call], { ...spec.params(p), ...(file ?? {}) });
  // the database kept its own state and says why in plain words (a statement that changed since it was read)
  if (r?.ok === false && typeof r.message === 'string') return fail(r.message, 'refused', 409);
  const words = typeof spec.done === 'function' ? spec.done(p, r) : spec.done;
  if (spec.money === 'refund') {
    if (r?.ready !== true) return done({ message: r?.declined ? 'Declined.' : words.replace('{waiting}', 'It waits for an Admin who did not ask for it.') });
    const out = await sendRefund(r);
    return out.ok ? done({ message: out.message }) : fail(out.message, 'refused', 502);
  }
  return done({ message: words, ...(spec.returns === 'id' && typeof r?.id === 'string' ? { id: r.id } : {}) });
}

/** One evidence photo, sent by itself before the save: the same checks and the same store as the website's upload route. */
async function evidencePhoto(me: AppStaff, req: Request, body: unknown): Promise<Response> {
  const f = obj(body); const kind = str(f, 'kind'), id = v(f, 'id', 40);
  if ((kind !== 'claim_id' && kind !== 'charge_id') || !UUID.test(id)) return fail('That fee was not found.', 'refused', 422);
  // the door checks the role and the fee or claim and names its job before the photo is stored
  const chk = await door<{ job_id?: unknown } | null>(me, 'staff_do', 'fee_evidence_attach', { [kind]: id, check_only: 'true' });
  if (typeof chk?.job_id !== 'string' || !UUID.test(chk.job_id)) return fail('That job was not found.', 'refused', 422);
  return received(await receive({ headers: req.headers, owner: ownerOf.staff(me.id), place: 'evidence', file: f.file, rule: 'photo', prefix: `evidence/${chk.job_id}`, about: id, perHour: 200 }));
}

/** Evidence for a fee or a damage claim: the door checks the role and the fee or claim and names its job before any photo
 *  is stored; the photos go under that job, then the same door call as the site's action records them. */
async function evidence(me: AppStaff, req: Request, raw: unknown): Promise<Response> {
  const p = obj(raw); const spec = ACTS.attachEvidence!;
  const target = str(p, 'claim_id') ? { claim_id: str(p, 'claim_id') } : { charge_id: str(p, 'charge_id') };
  const save = (keys: string[]) => door(me, spec.call, spec.name as DoorNames[typeof spec.call], spec.params({ ...p, keys }));
  // the photos went ahead by themselves; this names them. Sent twice it is one save
  if (Array.isArray(p.uploads)) {
    await once(uploadKey(req.headers), ownerOf.staff(me.id), 'evidence-save', async () => {
      await save(await uploadedKeys(ownerOf.staff(me.id), 'evidence', Object.values(target)[0]!, p.uploads, 8));
      return { ok: true };
    });
    return done({ message: 'Evidence saved.' });
  }
  const chk = await door<{ job_id?: unknown } | null>(me, 'staff_do', 'fee_evidence_attach', { ...target, check_only: 'true' });
  const up = await evidenceKeys(p.photos, typeof chk?.job_id === 'string' ? chk.job_id : '');
  if (!up.ok) return fail(up.message, 'refused', 422);
  await save(up.keys);
  return done({ message: 'Evidence saved.' });
}

/** One covered number, by a press that the audit log keeps (0246). */
async function showNumber(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw);
  return done(await door<{ numbers: Array<{ label: string; phone: string }> }>(me, 'staff_do', 'contact_show', { kind: v(b, 'kind', 10), id: v(b, 'id', 40) }));
}
/** An expense with the picture or PDF of its receipt: the file is stored first and taken away again when the save is refused. */
async function expenseFile(me: AppStaff, name: string, raw: unknown): Promise<Response> {
  if (!RECEIPT.has(name)) return fail('Not found.', 'not_found', 404);
  if (me.grace) return fail(GRACE, 'refused', 503);
  const p = obj(raw), b64 = typeof p.receipt === 'string' ? p.receipt : '';
  if (!b64) return fail('Add a picture or PDF of the receipt.', 'bad_request', 400);
  if (b64.length > 14_000_000) return fail('That file is too large. Send one up to 10 MB.', 'bad_request', 413);
  const up = await storeReceipt(new File([Buffer.from(b64, 'base64')], v(p, 'receipt_name', 120) || 'receipt'));
  if (!up.ok) return fail(up.message, 'refused', 422);
  let out: Response;
  try { out = await act(me, name, p, up.receipt); } catch (e) { await dropReceipt(up.receipt.receipt_key); throw e; }
  if (!out.ok) await dropReceipt(up.receipt.receipt_key);
  return out;
}
/** The receipt of one expense, or a company's monthly statement as a PDF. The database decides who may open it. */
async function paper(me: AppStaff, raw: unknown): Promise<Response> {
  const id = v(obj(raw), 'id', 40), none = () => fail('That file was not found.', 'not_found', 404);
  if (!UUID.test(id)) return none();
  if (v(obj(raw), 'kind', 12) === 'statement') {
    const s = await door<Paper | null>(me, 'staff_read', 'statement_paper', { id });
    return s ? done({ type: 'application/pdf', name: `cleanguys-statement-${s.number}.pdf`, data: Buffer.from(await paperPdf(s)).toString('base64') }) : none();
  }
  const f = await door<{ key: string; name: string; content_type: string } | null>(me, 'staff_read', 'expense_file', { id });
  const got = f ? await documents().get(f.key) : null;
  return f && got ? done({ type: f.content_type, name: `receipt-${id.slice(0, 8)}.${f.key.split('.').pop()}`, data: Buffer.from(got.body as Uint8Array).toString('base64') }) : none();
}

/** Call on the shared line: the hub places the call in its browser phone from the shared number (Sales: only a lead
 *  they own). The answer is the hub's phone page, which the app opens. */
async function callLead(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw), id = v(b, 'id', 40);
  if (!UUID.test(id)) return fail('That was not found.', 'not_found', 404);
  const t = await door<{ phone: string; name: string | null; about: { kind: string; id: string } }>(me, 'staff_do', 'contact_call', { kind: v(b, 'kind', 10) || 'lead', id, n: v(b, 'n', 1) });
  let base: string | null = null;
  try { base = env.hubInternalUrl(); } catch { base = null; }
  const k = env.toHub;
  const r = await requestHubCall(base && k.keyId && k.secret ? { base, keyId: k.keyId, secret: k.secret } : null, { to: t.phone, staffId: me.id, about: t.about, name: t.name });
  return r.ok ? done({ url: r.url }) : fail(r.message, 'refused', 422);
}

/** A private staff file (photos, evidence, company documents), the same keys the site's /staff/files serves. */
async function file(me: { role: Role }, raw: unknown): Promise<Response> {
  const key = v(obj(raw), 'key', 200);
  if (!mayOpenFile(me.role, key)) return fail('That file was not found.', 'not_found', 404);
  const f = await documents().get(key);
  if (!f) return fail((await wentOnTime(key)) ? GONE : 'That file was not found.', 'not_found', 404);
  return done({ type: f.contentType, data: Buffer.from(f.body as Uint8Array).toString('base64') });
}

const r = (method: 'GET' | 'POST', path: string, perMinute: number, what: string): MobileRoute => ({ method, path, auth: 'module', perMinute, what });
const R = {
  begin: r('POST', '/staff/auth/begin', 10, 'Staff: email and password to the hub, which asks for the second step'),
  finish: r('POST', '/staff/auth/finish', 10, 'Staff: the second-step code to an app token (hub assertion checked)'),
  signOut: r('POST', '/staff/sign-out', 30, 'Staff: ends this phone\'s sign-in and its hub session'),
  me: r('GET', '/staff/me', 120, 'Staff: who is signed in, the role, suspended or not'),
  restore: r('POST', '/staff/restore', 5, 'Staff: a suspended person asks for access back'),
  read: r('POST', '/staff/read', 120, 'Staff: one of the staff pages\' door reads, by name'),
  act: r('POST', '/staff/act', 60, 'Staff: one of the staff pages\' actions, by name'),
  evidence: r('POST', '/staff/evidence', 20, 'Staff: photos and a note as evidence for a fee or a damage claim'),
  evidencePhoto: { ...r('POST', '/staff/evidence-photo', 60, 'Staff: one evidence photo, sent in the background before the save'), form: true as const },
  expenseFile: r('POST', '/staff/expense-file', 20, 'Staff: an expense with its receipt, or a receipt for an expense'),
  paper: r('POST', '/staff/paper', 60, 'Staff: the receipt of an expense, or a statement as a PDF'),
  call: r('POST', '/staff/call', 10, 'Staff: call a person on the shared line'),
  number: r('POST', '/staff/number', 30, 'Staff: show one covered phone number'),
  file: r('POST', '/staff/file', 60, 'Staff: a private file (photo, evidence, document)')
};

export const mobileModule: MobileModule = {
  routes: Object.values(R),
  async handle(ctx) {
    const { route, body, req } = ctx;
    if (route === R.begin) return begin(body);
    if (route === R.finish) return finish(body);
    if (route === R.signOut) {
      const t = bearerToken(req.headers.get('authorization'), 'crew');
      if (t) await server('staff_app_session_end', { token_sha256: tokenHash(t) });
      return done({});
    }
    if (route === R.me) return staffDoor(ctx, async (me) => {
      const st = me.suspended ? await server<{ suspended: boolean; reason?: string | null; requested_at?: string | null }>('staff_restore_request', { staff_id: me.id }) : null;
      return done({ id: me.id, name: me.name, role: me.role, functions: [me.role], suspended: me.suspended, grace: me.grace, restore: st ? { reason: st.reason ?? null, requested_at: st.requested_at ?? null } : null });
    }, { suspended: true });
    if (route === R.restore) return staffDoor(ctx, async (me) => {
      await server('staff_restore_request', { staff_id: me.id, ask: true });
      return done({ message: 'Sent. An Admin was told and restores your access.' });
    }, { suspended: true });
    if (route === R.read) return staffDoor(ctx, async (me) => {
      const name = v(obj(body), 'name', 40);
      const spec = Object.hasOwn(READS, name) ? READS[name] : undefined;
      const p = readParams(name, obj(body).params);
      if (!spec || !p) return fail('Not found.', 'not_found', 404);
      const d = await door<unknown>(me, spec.call, spec.name as DoorNames[typeof spec.call], p);
      // the Accounting tables are the site's own (features/staff/ledger), so the app shows what the page shows
      if (name === 'accounting' && d && typeof d === 'object') return done({ ...(d as object), tables: ledgerTables(d as Record<string, unknown>), csv: ledgerCsv(ledgerTables(d as Record<string, unknown>, true)), views: VIEWS });
      // pay terms and commission in the words of the page (features/subs/program), and for an Admin the fields of the form
      if (name === 'sub' && d) { const x = d as { pay_terms?: PayTerms | null }; return done({ ...x, pay_terms: x.pay_terms ? payForApp(x.pay_terms, me.role === 'admin') : null }); }
      if (name === 'tips' && d) { const c = (d as { commission?: Commission }).commission; return done({ ...(d as object), commission: c && (c.on || c.mine.length || c.all?.length) ? { ...c, copy: { mine: COMMISSION.mine, owed: COMMISSION.owed, all: COMMISSION.all, none: COMMISSION.none, ownPaid: COMMISSION.ownPaid }, mine: c.mine.map((r) => ({ ...r, state: COMMISSION.state(r) })), all: c.all?.map((r) => ({ ...r, state: COMMISSION.state(r) })) ?? null } : null }); }
      // the reason as one line, as on the page
      if (name === 'leads' && Array.isArray(d)) return done((d as Array<{ heat: Heat }>).map((l) => ({ ...l, heat: heatLine(l.heat) })));
      return done(d);
    });
    if (route === R.act) return staffDoor(ctx, (me) => act(me, v(obj(body), 'name', 40), obj(body).params));
    if (route === R.evidence) return staffDoor(ctx, (me) => evidence(me, req, obj(body).params));
    if (route === R.evidencePhoto) return staffDoor(ctx, (me) => evidencePhoto(me, req, body));
    if (route === R.number) return staffDoor(ctx, (me) => showNumber(me, body));
    if (route === R.expenseFile) return staffDoor(ctx, (me) => expenseFile(me, v(obj(body), 'name', 40), obj(body).params));
    if (route === R.paper) return staffDoor(ctx, (me) => paper(me, body));
    if (route === R.call) return staffDoor(ctx, (me) => callLead(me, body));
    if (route === R.file) return staffDoor(ctx, (me) => file(me, body));
    return fail('Not found.', 'not_found', 404);
  }
};
