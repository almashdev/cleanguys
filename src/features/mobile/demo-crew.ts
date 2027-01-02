import { isoDay } from '@almash/kit/time';
import type { SubHome } from '@/server/sub';

// The made-up crew company an app store's reviewer signs in to (0281). Nothing here is in the database: the same pages of the app
// get these answers in place of public.server's, in the same shapes, so no real job, client, payout or company is ever near. What
// the reviewer presses changes `DemoState`, kept with their sign-in alone. Pure, so the whole walk runs in a unit test.
export interface DemoState {
  offer?: 'accepted' | 'declined'; read?: true;
  jobs?: Record<string, { status?: string; in?: string | null; minutes?: number; ticked?: string[]; notes?: Array<{ body: string; at: string }>; issues?: Array<{ id: string; kind: string; body: string; at: string }> }>;
}
export class DemoRefusal extends Error {}
export const DEMO_COPY = {
  notKept: 'This is a made-up company for a look around, so this is not saved here. Jobs, offers, the clock, the checklist and notes do work.',
  wrong: 'That code does not open anything. Check it, or ask us for a new one.', busy: 'That is a lot of tries. Wait an hour and try again.',
  left: 'The made-up company is closed. You are signed out.'
} as const;
/** What a demo sign-in may press; every other write is refused before any real code runs. */
export const DEMO_WRITES: ReadonlySet<string> = new Set(['/crew/jobs/:id/status', '/crew/jobs/:id/clock', '/crew/offers/:id/answer', '/crew/offers/:id/reply', '/crew/jobs/:id/checklist', '/crew/jobs/:id/note', '/crew/jobs/:id/issue',
  '/crew/notices/read', '/crew/glance', '/crew/glance/card']);

const ID = (n: number) => `de300000-0000-4000-8000-00000000000${n}`;
export const DEMO_IDS = { today: ID(1), soon: ID(2), offered: ID(3), invoiced: ID(4), paid: ID(5), offer: ID(9) } as const;
const CLIENT = { client: 'Sam Sample', client_phone: '+14165550142' };
interface Base { id: string; n: number; service: string; slug: string; city: string; address: string; in: number; start: string | null; end: string | null; cents: number; status: string; notes: string | null; access: string | null; checklist: string[] }
const JOBS: readonly Base[] = [
  { id: DEMO_IDS.today, n: 1, service: 'Window Cleaning', slug: 'window-cleaning', city: 'Toronto', address: '100 Example Street, Toronto', in: 0, start: '09:00:00', end: '11:00:00', cents: 32000, status: 'assigned', notes: 'Two storeys. Inside and outside.', access: 'Side gate is open. Ring the bell first.',
    checklist: ['Before photos of each side of the house', 'Screens removed and cleaned', 'Glass, frames and sills cleaned', 'Screens put back', 'After photos of each side of the house'] },
  { id: DEMO_IDS.soon, n: 2, service: 'Gutter Cleaning', slug: 'gutter-cleaning', city: 'Mississauga', address: '20 Sample Avenue, Mississauga', in: 3, start: '13:00:00', end: '15:00:00', cents: 24000, status: 'scheduled', notes: null, access: null,
    checklist: ['Before photos of each run of gutter', 'Gutters cleared by hand', 'Downspouts flushed and running free', 'After photos of each run of gutter'] },
  { id: DEMO_IDS.offered, n: 3, service: 'Pressure Washing', slug: 'pressure-washing', city: 'Oakville', address: '5 Model Road, Oakville', in: 6, start: '10:00:00', end: '12:00:00', cents: 41000, status: 'scheduled', notes: null, access: null,
    checklist: ['Before photos of every surface', 'Plants and outlets covered', 'Surfaces washed at the right pressure', 'After photos of every surface'] },
  { id: DEMO_IDS.invoiced, n: 4, service: 'Gutter Cleaning', slug: 'gutter-cleaning', city: 'Toronto', address: '8 Example Street, Toronto', in: -2, start: '09:00:00', end: '11:00:00', cents: 24000, status: 'invoiced', notes: null, access: null, checklist: ['Gutters cleared by hand', 'Downspouts flushed and running free'] },
  { id: DEMO_IDS.paid, n: 5, service: 'Window Cleaning', slug: 'window-cleaning', city: 'Oakville', address: '31 Model Road, Oakville', in: -9, start: '09:00:00', end: '11:00:00', cents: 32000, status: 'paid', notes: null, access: null, checklist: ['Glass, frames and sills cleaned', 'Screens put back'] }
];
const DONE = ['completed', 'invoiced', 'paid'], OPEN = ['scheduled', 'assigned', 'en_route', 'in_progress'];
/** The step a job must be at before the next one, as the database has it. */
const BEFORE: Record<string, string[]> = { en_route: ['scheduled', 'assigned'], in_progress: ['scheduled', 'assigned', 'en_route'], completed: ['in_progress'] };
const HOUR = 3_600_000, DAY = 24 * HOUR;
const number = (j: Base) => `CG-DEMO-${j.n}`;
const window = { starts: '08:00', ends: '18:00' };

/** The answer to one call of the crew's pages, and the state when the call changed it. */
export function demoAnswer(name: string, p: Record<string, unknown>, state: DemoState, now = new Date()): { data: unknown; state?: DemoState } {
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  // a calendar day in Toronto: counted from its noon, so a clock change never moves it
  const day = (n: number) => new Date(Date.parse(`${isoDay(now)}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  const mineOf = (id: string) => state.jobs?.[id] ?? {};
  const statusOf = (j: Base) => mineOf(j.id).status ?? j.status;
  const row = (j: Base) => ({ id: j.id, job_number: number(j), status: statusOf(j), service: j.service, city: j.city, area: j.city, date: day(j.in), start: j.start, end: j.end, payout_cents: j.cents, site: false });
  const offered = JOBS.find((j) => j.id === DEMO_IDS.offered)!;
  const mine = JOBS.filter((j) => j !== offered || state.offer === 'accepted');
  const open = mine.filter((j) => OPEN.includes(statusOf(j))), finished = mine.filter((j) => DONE.includes(statusOf(j))).sort((a, b) => b.in - a.in);
  const offer = { ...row(offered), status: 'quote_accepted', payout_cents: null, offer_id: DEMO_IDS.offer, mode: 'first_come', offer_payout_cents: offered.cents, expires_at: at(20 * HOUR) };
  const find = (id: unknown) => { const j = mine.find((x) => x.id === id); if (!j) throw new DemoRefusal('That job was not found.'); return j; };
  const set = (id: string, more: NonNullable<DemoState['jobs']>[string]): DemoState => ({ ...state, jobs: { ...state.jobs, [id]: { ...mineOf(id), ...more } } });
  const openOne = () => { const j = find(p.id); if (!OPEN.includes(statusOf(j))) throw new DemoRefusal('This job is done.'); return j; };

  switch (name) {
    case 'sub_home': {
      const notices = [...(state.offer ? [] : [{ id: 2, title: 'New job offer: Pressure Washing', url: `/subcontractor/jobs/${offered.id}`, at: at(-2 * HOUR), read: !!state.read }]), { id: 1, title: 'A payout was sent to you', url: '/subcontractor/earnings', at: at(-3 * DAY), read: true }];
      return { data: {
        company: { id: 'de300000-0000-4000-8000-0000000000aa', name: 'Example Exterior (demo)', status: 'active', paused_reason: null, contact_name: 'Alex Example', legal_name: 'Example Exterior Inc.', business_number: null, phone: '+14165550150', email: 'crew@example.test',
          address: '1 Example Street', city: 'Toronto', postal: 'M5V 1A1', services: ['window-cleaning', 'gutter-cleaning', 'pressure-washing'], areas: ['toronto', 'mississauga', 'oakville'], rating: 4.8, review_count: 12, agreement_signed_at: at(-60 * DAY) },
        steps: { details: true, services: true, insurance: true, wsib: true, payouts: true, agreement: true }, call: null, track: null, documents: [], payouts_account: { payouts_enabled: true, details_submitted: true, currently_due: [] },
        offers: state.offer ? [] : [offer], today: open.filter((j) => j.in === 0).map((j) => ({ ...row(j), address: j.address, ...CLIENT, alt_contact: null })), upcoming: open.filter((j) => j.in > 0).map(row),
        terms: [], pay_terms: null, sign_again: null, notices, unread: notices.filter((n) => !n.read).length,
        options: { services: [['window-cleaning', 'Window Cleaning'], ['gutter-cleaning', 'Gutter Cleaning'], ['pressure-washing', 'Pressure Washing']].map(([slug, n]) => ({ slug: slug!, name: n! })), areas: [['toronto', 'Toronto'], ['mississauga', 'Mississauga'], ['oakville', 'Oakville']].map(([slug, n]) => ({ slug: slug!, name: n! })) }
      } satisfies SubHome };
    }
    case 'sub_data_checks': return { data: { issues: [] } };
    case 'sub_bank': return { data: { holder: 'Example Exterior Inc.', last4: '0000', verified: true } };
    case 'sub_jobs': return { data: { open: open.map(row), done: finished.map(row) } };
    case 'sub_job': {
      if (p.id === offered.id && !state.offer) return { data: { ...offer, mine: false, checklist: offered.checklist } };
      const j = mine.find((x) => x.id === p.id); if (!j) return { data: null };
      const m = mineOf(j.id), isOpen = OPEN.includes(statusOf(j));
      return { data: { ...row(j), mine: true, address: j.address, client: CLIENT.client, client_phone: isOpen ? CLIENT.client_phone : null, alt_contact: null, lines: [{ label: j.service, quantity: 1 }], notes: j.notes, access_notes: isOpen ? j.access : null, ready: null, weather: null,
        checklist: j.checklist, ticked: Object.fromEntries((m.ticked ?? (DONE.includes(j.status) ? j.checklist.map((_, i) => String(i)) : [])).map((k) => [k, true])), photos: [], done_at: isOpen ? null : at(j.in * DAY), clocked_in: m.in ?? null, minutes: m.minutes ?? 0,
        issues: (m.issues ?? []).map((i) => ({ id: i.id, kind: i.kind, body: i.body, status: 'open', answer: null, created_at: i.at })), job_notes: (m.notes ?? []).map((n) => ({ ...n, from: 'you' })) } };
    }
    case 'sub_earnings': {
      const rows = finished.map((j) => ({ job_number: number(j), service: j.service, done_at: at(j.in * DAY), payout_cents: j.cents, status: j.status === 'paid' ? 'sent' : j.status === 'invoiced' ? 'approved' : 'waiting',
        eligible_at: j.status === 'invoiced' ? at(DAY) : null, sent_at: j.status === 'paid' ? at(-3 * DAY) : null, minutes: mineOf(j.id).minutes ?? 120 }));
      const sum = (sent: boolean) => rows.filter((r) => (r.status === 'sent') === sent).reduce((n, r) => n + r.payout_cents, 0);
      return { data: { rows, tips: [{ job_number: 'CG-DEMO-5', cents: 2000, at: at(-8 * DAY), status: 'sent', eligible_at: null }], totals: { waiting: sum(false), sent: sum(true), tips: 2000 } } };
    }
    case 'sub_statements': return { data: [] };
    case 'sub_statement_paper': case 'wl_lead_get': return { data: null };
    case 'sub_file_ok': return { data: { ok: false } };
    case 'sub_calendar': return { data: { teams: 1, custom: true, off: [], hours: Object.fromEntries(Array.from({ length: 7 }, (_, d) => [String(d), window])),
      days: Array.from({ length: 14 }, (_, n) => ({ day: day(n), off: false, window, jobs: open.filter((j) => j.in === n).map(row) })) } };
    case 'crew_notices': return { data: [
      { kind: 'crew_offers', label: 'Job offers', about: 'A new job offer, or a job offered to your company only.', email: 'now', text: true, push: true, day: false },
      { kind: 'crew_jobs', label: 'Changes to your jobs', about: 'A job is confirmed, moved, cancelled or taken back, photos are missing, or Dispatch answered you.', email: null, text: true, push: true, day: false }] };
    // no site of its own: the page says so in its own words
    case 'wl_site_get': return { data: { on: false, company_status: 'active', root: null, fee_pct: 10, domain_price_cents: 1500, service_limit: 5, services: [], leads: [], site: null, old_plan: false, before_plans: false,
      plan: { on: false, card: null, plans: [], current: 'free', currency: 'cad', receipts: [], grace_days: 7, subscription: null } } };
    case 'glance_open': return { data: { showing: null, seen: [], facts: { kind: 'crew', week: open.length, offers: state.offer ? [] : [{ id: DEMO_IDS.offer, job_id: offered.id, expires_at: offer.expires_at, service: offered.service }],
      jobs: open.map((j) => ({ id: j.id, number: number(j), service: j.service, status: statusOf(j), at: at(j.in * DAY + 30 * 60_000), timed: true, since: null, clocked: !!mineOf(j.id).in, late: false })) } } };
    case 'glance_card': return { data: { ok: true } };

    case 'sub_offer_answer': {
      if (p.offer_id !== DEMO_IDS.offer || state.offer) throw new DemoRefusal('This offer is no longer open.');
      return { data: { ok: true }, state: { ...state, offer: p.accept ? 'accepted' : 'declined' } };
    }
    case 'sub_job_status': {
      const j = find(p.id), to = String(p.status);
      if (statusOf(j) === to) return { data: { ok: true } };
      if (!BEFORE[to]?.includes(statusOf(j))) throw new DemoRefusal('That step does not fit this job now.');
      // a finished job stops its clock, as on a real one
      const m = mineOf(j.id);
      return { data: { ok: true }, state: set(j.id, { status: to, ...(to === 'completed' && m.in ? { in: null, minutes: (m.minutes ?? 0) + Math.max(1, Math.round((now.getTime() - Date.parse(m.in)) / 60_000)) } : {}) }) };
    }
    case 'sub_clock': {
      const j = openOne(), m = mineOf(j.id);
      if (p.action === 'in') return { data: { ok: true }, state: m.in ? state : set(j.id, { in: at(0) }) };
      if (!m.in) throw new DemoRefusal('You are not clocked in on this job.');
      return { data: { ok: true }, state: set(j.id, { in: null, minutes: (m.minutes ?? 0) + Math.max(1, Math.round((now.getTime() - Date.parse(m.in)) / 60_000)) }) };
    }
    case 'sub_checklist_save': { const j = openOne(); return { data: { ok: true }, state: set(j.id, { ticked: (p.ticked as string[]).filter((k) => j.checklist[Number(k)] !== undefined) }) }; }
    case 'sub_note_add': { const j = find(p.id), was = mineOf(j.id).notes ?? []; return { data: { ok: true }, state: set(j.id, { notes: [{ body: String(p.body).slice(0, 500), at: at(0) }, ...was].slice(0, 5) }) }; }
    case 'sub_issue_add': { const j = find(p.id), was = mineOf(j.id).issues ?? []; return { data: { ok: true }, state: set(j.id, { issues: [{ id: `${j.id}-${was.length + 1}`, kind: String(p.kind), body: String(p.body).slice(0, 500), at: at(0) }, ...was].slice(0, 5) }) }; }
    case 'sub_notices_read': return { data: { ok: true }, state: { ...state, read: true } };
  }
  throw new DemoRefusal(DEMO_COPY.notKept);
}
