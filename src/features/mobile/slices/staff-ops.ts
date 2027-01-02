import { answerAsk } from '@/features/staff/answering';
import { agentName, agentState, changeRows, deskAction, desksOf, knownParts, SOURCE_WORDS, STATUS_WORDS, type AgentKnowledge, type AgentOverview, type KnownLine } from '@almash/kit/agents';
import { readBugReport, BUG_STATUSES } from '@almash/kit/bug-report';
import { learnError } from '@almash/kit/learn';
import { asideRows, passMailOn } from '@almash/kit/mail-in';
import type { MailRow } from '@almash/kit/mail-in/MailList';
import { STATE_WORD, stateLine, type DocRow, type DocView } from '@almash/kit/sign-docs';
import { gscConfig } from '@/integrations/search';
import { documents } from '@/integrations/esign';
import { door, server } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { env } from '@/lib/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { mayChat } from '@/features/staff/menu';
import { chatStaff } from '@/server/chat';
import { inboxFor } from '@/server/inbox';
import { bugReportRoute, bugShot, storeBugReport } from '@/server/bug-report';
import { addCompanyDocumentVersion } from '@/server/company-document-file';
import { liveMapFor } from '@/server/live-map';
import { gridCounts } from '@/server/grid';
import { bestText, priceText, termLabel, totalText, type QuoteBoard } from '@almash/kit/supplier-quotes';
import { signDocs } from '@/server/sign-docs';
import { learn } from '@/features/learn/server';
import { BUCKET, COPY, KINDS, WAITS, sla, wait } from '@/features/staff-ops/copy';
import type { MobileRoute } from '../contract';
import { forApps } from '../guide-blocks';
import { done, fail, type MobileModule } from '../respond';
import { SUSPENDED, staffDoor, type AppStaff } from './staff';

// The staff pages that are not a list of jobs or money, in the app (REQ-094): unanswered, inbox, live chat, To do,
// alerts, live, visitors, search, data checks, work chats, prize games, SEO, company documents, bug reports, guide and
// academy. Every call is the site page's own door read, server action or kit function, by name, and the database checks
// the person, the second step and the role. The sign-in and the token are the staff slice's (staffDoor).
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
const str = (p: Record<string, unknown>, k: string, n = 300) => (typeof p[k] === 'string' ? (p[k] as string).slice(0, n) : typeof p[k] === 'number' ? String(p[k]) : '');
const trim = (p: Record<string, unknown>, k: string, n = 300) => str(p, k, n).trim();
const yes = (p: Record<string, unknown>, k: string) => p[k] === true || p[k] === 'on' || p[k] === 'true';

// ------------------------------------------------------------------ reads
interface Read { call: 'staff_read' | 'admin_read'; name: string; copy: keyof typeof COPY; keys?: Record<string, RegExp>; defaults?: Record<string, unknown> }
/** Every read the app may make, with the door call the site page uses and the only parameters it passes. */
export const READS: Record<string, Read> = {
  unanswered: { call: 'staff_read', name: 'unanswered', copy: 'unanswered' },
  messages: { call: 'staff_read', name: 'messages', copy: 'inbox', keys: { id: UUID }, defaults: { id: '' } },
  work_chats: { call: 'staff_read', name: 'work_chats', copy: 'workChats' },
  todos: { call: 'staff_read', name: 'todos', copy: 'todos' },
  data_issues: { call: 'staff_read', name: 'data_issues', copy: 'dataChecks' },
  search: { call: 'staff_read', name: 'search', copy: 'search', keys: { q: /^[^\u0000-\u001f]{0,80}$/ } },
  game_claims: { call: 'staff_read', name: 'game_claims', copy: 'games' },
  game_prizes: { call: 'admin_read', name: 'game_prizes', copy: 'games' },
  live_now: { call: 'staff_read', name: 'live_now', copy: 'live' },
  alerts: { call: 'staff_read', name: 'alerts', copy: 'alerts' },
  agents: { call: 'staff_read', name: 'agents', copy: 'agents' },
  notice_prefs: { call: 'staff_read', name: 'notice_prefs', copy: 'alerts' },
  visitors: { call: 'staff_read', name: 'visitors', copy: 'visitors', keys: { view: /^(live|history)$/ }, defaults: { view: 'live' } },
  live_map: { call: 'staff_read', name: 'live_map', copy: 'visitors' },
  seo: { call: 'staff_read', name: 'seo', copy: 'seo' },
  sign_docs: { call: 'staff_read', name: 'sign_docs', copy: 'documents', keys: { q: /^[^\u0000-\u001f]{0,60}$/ }, defaults: { q: '' } },
  sourcing: { call: 'staff_read', name: 'sourcing', copy: 'supplierPrices' },
  sign_doc: { call: 'staff_read', name: 'sign_doc', copy: 'documents', keys: { id: UUID }, defaults: { id: '' } },
  company_documents: { call: 'admin_read', name: 'company_documents', copy: 'companyDocuments' }
};
/** What we tell customers, as the site's page lists it: each line with what it says and its buttons. */
function knownWords(k: AgentKnowledge) {
  const { differ, asks, topics, off } = knownParts(k), row = (r: KnownLine, says: string, ...acts: Array<[string, string]>) => ({ id: r.id, ask: r.ask, says, acts });
  return { names: k.settings.map((s) => `${s.write} ${s.about}`).join(', '), rows: [
    ...differ.map((r) => row(r, `Two answers differ. In use: ${r.instead_of ?? 'no answer now'}. Your team said: ${r.answer}`, ['know_on', 'Use the new answer'], ['know_off', 'Keep the one in use'])),
    ...asks.map((r) => row(r, `${r.answer} May the website say this too?`, ['know_on', 'Yes'], ['know_off', 'No, take it away'])),
    ...topics.flatMap(([, rows]) => rows.filter((r) => !r.asks)).map((r) => row(r, r.answer, ['know_off', 'Take away'])),
    ...off.map((r) => row(r, `Taken away: ${r.answer}`, ['know_on', 'Put it back']))] };
}
/** The Agents page in words, so the app shows what the site shows (kit agents). */
const agentWords = (d: AgentOverview) => ({ ...d, changes: d.admin ? changeRows(d) : [], known: d.admin && d.knowledge ? knownWords(d.knowledge) : null, knowledge: undefined,
  asks: d.roles.filter((r) => r.enabled).flatMap(desksOf).map((k) => [k.role, agentName(d.roles, k.role)]),
  roles: d.roles.map((r) => ({ ...r, title: r.name ? `${r.name}, ${r.label}` : r.label, looks_after: desksOf(r).length > 1 ? desksOf(r).map((k) => k.label).join(', ') : null, state: agentState(r), can_switch: d.admin && (r.enabled || r.has_key && r.academy.trained) })),
  items: d.items.slice(0, 40).map((i) => ({ ...i, who: agentName(d.roles, i.role), status_word: STATUS_WORDS[i.status], source_word: SOURCE_WORDS[i.source] })) });
/** The words the site page shows around its data, sent with the data so the app and the site read one module. */
export function copyFor(name: string, d: unknown): Record<string, unknown> {
  const c: Record<string, unknown> = { ...COPY[READS[name]!.copy] };
  if (name === 'unanswered') c.sub = sla(Number((d as { sla_minutes?: number })?.sla_minutes) || 0);
  if (name === 'seo') c.buckets = BUCKET;
  if (name === 'company_documents') c.kinds = KINDS;
  // where each document stands, in the site's words (kit sign-docs)
  if (name === 'sign_docs') c.lines = Object.fromEntries((d as DocRow[]).map((x) => [x.id, { state: STATE_WORD[x.state], line: stateLine(x, 'America/Toronto') }]));
  // each price in the words of the page: the price, what it includes and the best one
  if (name === 'sourcing') c.lines = Object.fromEntries((d as QuoteBoard).items.flatMap((i) => i.quotes.map((q) => [q.id, { price: priceText(q) ?? 'No price', state: q.best ? bestText(q, i) : q.ended ? 'Price ended' : !q.verified && q.unit_price !== null ? 'To confirm' : null,
    line: [q.price_terms && !i.work ? termLabel(q.price_terms) : null, !i.work ? totalText(q, i.quantity) : null, q.lead_time].filter(Boolean).join(', ') }])));
  if (name === 'sign_doc') { const x = d as DocView; c.lines = { [x.id]: { state: STATE_WORD[x.state], line: stateLine(x, 'America/Toronto') } }; }
  return c;
}
/** The parameters a read may carry: only its listed keys, each matching its rule, over the page's defaults. */
export function readParams(name: string, raw: unknown): Record<string, unknown> | null {
  const spec = Object.hasOwn(READS, name) ? READS[name] : undefined; if (!spec) return null;
  const p: Record<string, unknown> = { ...spec.defaults };
  for (const [k, rule] of Object.entries(spec.keys ?? {})) { const v = obj(raw)[k]; if (typeof v === 'string' && v !== '' && rule.test(v)) p[k] = v.trim(); }
  return p;
}

// ------------------------------------------------------------------ actions
type P = Record<string, unknown>;
interface Act { call: 'staff_do' | 'admin_do'; name: string; params: (p: P) => P; done: string }
const a = (call: Act['call'], name: string, params: Act['params'], words: string): Act => ({ call, name, params, done: words });
/** The app's fields as the site's form, so both go through the kit's one list of desk actions. A switch that is off is a box without its tick. */
const deskForm = (p: P) => { const fd = new FormData(); for (const [k, v] of Object.entries(p)) if (typeof v === 'string' || v === true || k === 'on') fd.set(k, String(v)); return fd; };
/** Every action the app may run: the same door call, parameters and words as the site's server action of that name
 *  (src/server/actions/staff.ts and company-documents.ts). The database checks the role and the rule. */
export const ACTS: Record<string, Act> = {
  closeTodo: a('staff_do', 'todo_close', (p) => ({ id: trim(p, 'id') }), 'Done.'),
  snoozeTodo: a('staff_do', 'todo_snooze', (p) => ({ id: trim(p, 'id'), until: new Date(Date.now() + 24 * 3600_000).toISOString() }), 'Waiting until tomorrow.'),
  agentDesk: a('staff_do', 'agent_desk', (p) => deskAction(deskForm(p)) ?? { action: '' }, 'Saved.'),
  readAlerts: a('staff_do', 'alert_read', (p) => (trim(p, 'id') ? { id: trim(p, 'id') } : {}), 'Marked as read.'),
  setNoticePref: a('staff_do', 'notice_pref_set', (p) => ({ code: str(p, 'code'), email: yes(p, 'email') }), 'Saved.'),
  confirmWorkChat: a('staff_do', 'work_chat_confirm', (p) => ({ grp: str(p, 'grp'), joined: yes(p, 'joined'), tag_set: yes(p, 'tag_set') }), 'Saved. Welcome to the group.'),
  useGameCode: a('staff_do', 'game_code_use', (p) => ({ code: str(p, 'code') }), 'Code marked as used.'),
  saveGamePrize: a('admin_do', 'game_prize_save', (p) => ({ key: str(p, 'key'), label: str(p, 'label'), weight: Number(str(p, 'weight') || 0), active: yes(p, 'active') }), 'Prize saved.'),
  answerDataCheck: a('staff_do', 'data_check_answer', (p) => ({ key: str(p, 'key'), subject_id: str(p, 'subject_id'), answer: str(p, 'answer'), reason: str(p, 'reason') }), 'Saved.'),
  remindDataCheck: a('staff_do', 'data_check_remind', (p) => ({ subject_id: str(p, 'subject_id') }), 'Reminder sent to the company.'),
  disconnectGsc: a('admin_do', 'gsc_disconnect', () => ({}), 'Google is disconnected.'),
  saveCompanyDocument: a('admin_do', 'company_document_save', (p) => ({ id: str(p, 'id'), title: str(p, 'title'), kind: str(p, 'kind') || 'other', notes: str(p, 'notes'), expires_on: str(p, 'expires_on'), archived: str(p, 'archived') }), 'Saved.')
};
/** A document to sign (0180): the email goes out with the change, and staff read at once when it cannot. A PDF is prepared and
 *  downloaded on the website; the app follows it, reminds and withdraws. */
const SIGN: Record<string, { p: (p: P) => P; done: string }> = {
  remindSigner: { p: (p) => ({ what: 'remind', signer: trim(p, 'signer', 40) }), done: 'Reminder sent.' },
  withdrawDocument: { p: (p) => ({ what: 'withdraw', note: trim(p, 'note', 300) }), done: 'Withdrawn. Its links do not work any more.' }
};
async function signAct(me: AppStaff, spec: (typeof SIGN)[string], p: P): Promise<Response> {
  const d = await signDocs.act(me, trim(p, 'id', 40), spec.p(p));
  if (!d.ok) return fail(d.message, 'refused', d.status);
  return d.lost?.length ? fail(`Saved, but the email to ${d.lost.join(' and ')} did not go out. Check the address.`, 'refused', 422) : done({ message: spec.done });
}
const GRACE_ADMIN = 'Admin changes wait until the sign-in service answers again.';
async function act(me: AppStaff, name: string, raw: unknown): Promise<Response> {
  if (Object.hasOwn(SIGN, name)) return signAct(me, SIGN[name]!, obj(raw));
  const spec = Object.hasOwn(ACTS, name) ? ACTS[name] : undefined;
  if (!spec) return fail('Not found.', 'not_found', 404);
  const p = obj(raw);
  if (me.grace && (spec.call === 'admin_do' || name === 'agentDesk' && p.action === 'switch')) return fail(GRACE_ADMIN, 'refused', 503);
  await door(me, spec.call, spec.name as DoorNames[typeof spec.call], spec.params(p));
  return done({ message: name === 'saveCompanyDocument' && !trim(p, 'id') ? 'Added. Now add its file.' : spec.done });
}

// ------------------------------------------------------------------ chat, learn, bug reports, company documents
const CHAT = new Set(['inbox', 'counts', 'thread', 'reply', 'take', 'release', 'note', 'typing', 'close', 'reopen']);
async function chat(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw);
  if (!mayChat(me.role)) return fail('Your role does not include this.', 'refused', 403);
  if (!CHAT.has(str(b, 'action', 20))) return fail('Not found.', 'not_found', 404);
  const body = { action: b.action, status: str(b, 'status', 12), id: str(b, 'id', 60), body: str(b, 'body', 2000), after: Number(b.after) || 0, limit: Math.min(100, Number(b.limit) || 50) };
  const out = await chatStaff(me.id, body);
  return out.ok === false ? fail(String(out.error ?? 'That did not work.').slice(0, 200), 'refused', 422) : done(body.action === 'inbox' ? { ...out, copy: COPY.chat } : out);
}

/** The inbox of the website (kit inbox), and the emails that made no lead (kit mail-in). The database decides what the person sees and may do. */
async function inbox(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw), action = str(b, 'action', 12);
  if (action === 'aside') return done(asideRows((await door<{ rows: MailRow[] }>(me, 'staff_read', 'mail_aside', {})).rows));
  if (action === 'customer') return UUID.test(str(b, 'id', 40)) ? done({ id: await passMailOn((p) => door(me, 'staff_do', 'mail_customer', p), str(b, 'id', 40)) }) : fail('That email was not found.', 'not_found', 404);
  // who writes an answer now (0250): the app says so while somebody types
  if (action === 'answering') { const p = answerAsk(b); return p ? done(await door(me, 'staff_do', 'answering', p)) : fail('Not found.', 'not_found', 404); }
  const r = await inboxFor(me, b);
  return r.ok === false ? fail(String(r.error ?? 'That did not work.').slice(0, 300), 'refused', 422) : done({ data: r.data ?? null, copy: COPY.inbox });
}

async function academy(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw); const op = str(b, 'op', 12); const slug = str(b, 'slug', 61);
  try {
    if (op === 'guides') return done((await learn.guides(me.id)).map(forApps));
    if (op === 'home') return done(await learn.home(me.id));
    if (op === 'section') return SLUG.test(slug) ? done(await learn.section(me.id, slug)) : fail('That section was not found.', 'not_found', 404);
    if (op === 'attempt') {
      const answers = Array.isArray(b.answers) ? b.answers : [];
      if (!SLUG.test(slug) || answers.length < 1 || answers.length > 200 || !answers.every((x) => Number.isInteger(x) && x >= 0 && x < 100)) return fail('Answer every question, then send your answers.', 'bad_request', 400);
      return done(await learn.attempt(me.id, slug, answers as number[]));
    }
    if (op === 'seen') { const lesson = str(b, 'lesson', 40); return UUID.test(lesson) ? done(await learn.seen(me.id, lesson)) : fail('That lesson was not found.', 'not_found', 404); }
  } catch (e) { return fail(learnError(e), 'refused', 422); }
  return fail('Not found.', 'not_found', 404);
}

const b64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
/** The base64 pictures of a bug report, each at most 5 MB as the site's form allows. */
async function bugs(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw); const op = str(b, 'op', 8);
  if (op === 'list') return done({ ...(await server<object>('kit_bug_reports_read', { p_by: me.id, p: {} })), copy: COPY.bugReports });
  if (op === 'one' || op === 'shot' || op === 'update') {
    const id = trim(b, 'id', 40);
    if (!UUID.test(id)) return fail('That report was not found.', 'not_found', 404);
    if (op === 'one') { const r = await server('kit_bug_reports_read', { p_by: me.id, p: { id } }).catch(() => null); return r ? done(r) : fail('That report was not found.', 'not_found', 404); }
    if (op === 'shot') {
      const n = Number(b.n);
      const got = Number.isInteger(n) && n >= 0 && n <= 5 ? await bugShot(me.id, id, n) : null;
      return got ? done({ type: got.mime, data: Buffer.from(got.body).toString('base64') }) : fail('No such picture.', 'not_found', 404);
    }
    if (me.role !== 'admin') return fail('This needs an Admin.', 'refused', 403);
    if (me.grace) return fail(GRACE_ADMIN, 'refused', 503);
    const status = trim(b, 'status', 20);
    if (!(BUG_STATUSES as readonly string[]).includes(status)) return fail('Choose a status.', 'bad_request', 400);
    await server('kit_bug_report_update', { p_by: me.id, p: { id, status, note: str(b, 'note', 8000), fixed_in: str(b, 'fixed_in', 40) } });
    return done({ message: 'Saved.' });
  }
  if (op === 'new') {
    const photos = (Array.isArray(b.photos) ? b.photos : []).filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 6);
    if (photos.some((x) => x.length > 7_000_000)) return fail('Each picture must be under 5 MB.', 'bad_request', 413);
    const form = new FormData();
    form.set('report', JSON.stringify({ happened: str(b, 'happened', 4000), expected: str(b, 'expected', 2000), steps: str(b, 'steps', 4000), severity: str(b, 'severity', 20), portal: 'staff', page: str(b, 'page', 200) || '/staff', context: { source: 'app' }, logs: [] }));
    for (const x of photos) form.append('shot', new File([b64(x) as BlobPart], 'picture'));
    const r = await readBugReport(form, { origin: env.siteOrigin, portals: ['staff'], schema: SCHEMA_MARKER, userAgent: 'CleanGuys app' });
    if (!r.ok) return fail(r.message, 'bad_request', r.status === 413 ? 413 : 400);
    const out = await storeBugReport(me.id, r);
    return done({ message: 'Thanks. The report is with the team.', ...out });
  }
  return fail('Not found.', 'not_found', 404);
}

/** A picture ahead of its report, or the report itself, as the website's button sends them (kit bug-report/route). */
async function bugForm(me: AppStaff, req: Request, body: unknown): Promise<Response> {
  const form = new FormData();
  for (const [k, v] of Object.entries(obj(body))) if (typeof v === 'string' || v instanceof Blob) form.append(k, v);
  const headers = new Headers({ 'user-agent': req.headers.get('user-agent') ?? 'CleanGuys app' });
  const key = req.headers.get('idempotency-key'); if (key) headers.set('idempotency-key', key);
  return bugReportRoute(async () => me)(new Request(req.url, { method: 'POST', headers, body: form }));
}
/** The Live map asks for itself again (`?now=1` every few seconds, `?since=`). Refused is not_found, so the app takes the pins away. */
async function mapAsk(me: AppStaff, req: Request): Promise<Response> {
  const r = await liveMapFor(req, { id: me.id, aal: me.aal, role: me.role });
  const b = (await r.json()) as { error?: string };
  return r.ok ? done(b) : r.status === 403 ? fail(b.error ?? 'You do not have access.', 'not_found', 404) : fail(b.error ?? 'The map could not be read.', r.status === 401 ? 'auth' : 'refused', r.status);
}

const DOC_MAX = 28_000_000;
/** Company documents (Admin only, the database refuses anyone else): one version's file, or a new version. */
async function docs(me: AppStaff, raw: unknown): Promise<Response> {
  const b = obj(raw); const op = str(b, 'op', 8);
  if (op === 'file') {
    const id = trim(b, 'id', 40);
    if (!UUID.test(id)) return fail('Not found.', 'not_found', 404);
    const f = await door<{ key: string; content_type: string; title: string; version: number }>(me, 'admin_read', 'company_document_file', { id });
    const got = await documents().get(f.key);
    if (!got) return fail('Not found.', 'not_found', 404);
    const name = `${f.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'document'}-v${f.version}.${f.key.split('.').pop()}`;
    return done({ type: f.content_type, name, data: Buffer.from(got.body as Uint8Array).toString('base64') });
  }
  if (op === 'add') {
    if (me.grace) return fail(GRACE_ADMIN, 'refused', 503);
    const document = trim(b, 'document', 40); const data = str(b, 'data', DOC_MAX + 1);
    if (!UUID.test(document)) return fail('That document was not found.', 'not_found', 404);
    if (!data) return fail('Choose a PDF, PNG or JPEG file first.', 'bad_request', 400);
    if (data.length > DOC_MAX) return fail('The file is larger than 20 MB.', 'bad_request', 413);
    const refused = await addCompanyDocumentVersion(me, b64(data), document, str(b, 'note', 500));
    return refused ? fail(refused, 'refused', 422) : done({ message: 'Saved as the new version.' });
  }
  return fail('Not found.', 'not_found', 404);
}

// ------------------------------------------------------------------ routes
const r = (path: string, perMinute: number, what: string): MobileRoute => ({ method: 'POST', path, auth: 'module', perMinute, what });
const R = {
  read: r('/staff/ops/read', 120, 'Staff pages: one of the unanswered, messages, To do, alerts, live, visitors, live map, search, data checks, games, SEO and documents reads'),
  act: r('/staff/ops/act', 60, 'Staff pages: one of their actions (close a To-do, mark alerts read, answer a data check, and the rest)'),
  inbox: r('/staff/ops/inbox', 240, 'Staff: the inbox (list, conversation, history, answer, link, take) and the emails set aside'),
  chat: r('/staff/ops/chat', 240, 'Staff: the live chat inbox (list, thread, reply, take, hand back, note, close)'),
  academy: r('/staff/ops/academy', 60, 'Staff: the guide and the academy (read, quiz, mark a lesson read)'),
  bugs: r('/staff/ops/bugs', 60, 'Staff: bug reports (list, one, picture, new, Admin status)'),
  bugForm: { ...r('/staff/ops/bug-report', 90, 'Staff: a picture of a bug report ahead of it, and the report whose pictures are there'), form: true } as MobileRoute,
  liveMap: { ...r('/staff/ops/live-map', 120, 'Admin and Sales: the Live map asks again by itself (?now=1 who is here now, ?since= after something new)'), method: 'GET' } as MobileRoute,
  docs: r('/staff/ops/docs', 30, 'Admin: company documents (one version\'s file, a new version)')
};

export const mobileModule: MobileModule = {
  routes: Object.values(R),
  async handle(ctx) {
    const { route, body } = ctx;
    if (route === R.read) return staffDoor(ctx, async (me) => {
      const name = trim(obj(body), 'name', 40);
      const p = readParams(name, obj(body).params); const spec = Object.hasOwn(READS, name) ? READS[name] : undefined;
      if (!spec || !p) return fail('Not found.', 'not_found', 404);
      // the site page asks for a search only from two letters
      if (name === 'search' && trim(p, 'q', 80).length < 2) return done({ copy: copyFor(name, null), data: [] });
      let d = await door<unknown>(me, spec.call, spec.name as DoorNames[typeof spec.call], p);
      if (name === 'seo') d = { ...(d as object), grid: await gridCounts().catch(() => null), keys: !!gscConfig(env.siteOrigin).keys };
      if (name === 'unanswered') d = { ...(d as { rows: Array<{ minutes: number }> }), rows: (d as { rows: Array<{ minutes: number }> }).rows.map((x) => ({ ...x, label: WAITS[(x as { kind?: string }).kind ?? '']?.label, act: WAITS[(x as { kind?: string }).kind ?? '']?.act, wait: wait(x.minutes) })) };
      if (name === 'agents') d = agentWords(d as AgentOverview);
      return done({ copy: copyFor(name, d), data: d });
    });
    if (route === R.act) return staffDoor(ctx, (me) => act(me, trim(obj(body), 'name', 40), obj(body).params));
    if (route === R.inbox) return staffDoor(ctx, (me) => inbox(me, body));
    if (route === R.chat) return staffDoor(ctx, (me) => chat(me, body));
    if (route === R.academy) return staffDoor(ctx, (me) => academy(me, body));
    if (route === R.bugs) return staffDoor(ctx, (me) => bugs(me, body));
    if (route === R.bugForm) return staffDoor(ctx, (me) => bugForm(me, ctx.req, body));
    if (route === R.liveMap) return staffDoor(ctx, async (me) => (me.suspended ? fail(SUSPENDED, 'not_found', 404) : mapAsk(me, ctx.req)), { suspended: true });
    if (route === R.docs) return staffDoor(ctx, (me) => docs(me, body), { admin: true });
    return fail('Not found.', 'not_found', 404);
  }
};
