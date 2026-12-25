import { safeGlance, sayer, timeWords, type Board, type BoardChoice, type BoardRow, type GlanceLook, type GlanceTone, type GlanceView, type Live, type Vocab } from '@almash/kit/glance';

// What the phone shows outside the app (REQ-120): the widget and the Lock Screen and Dynamic Island card, from the facts of
// app.glance_facts (0143). A Lock Screen is public, so every text is one of these phrases with a job number, a count, a time
// or a service in it; the kit takes out anything else. Pure: the app's route and the minute tick share it.
export const SERVICES = ['Window Cleaning', 'Gutter Cleaning', 'Pressure Washing', 'Driveway Sealing', 'Landscaping', 'Snow Removal', 'Junk Removal', 'Leaf Cleanup', 'Spring Cleanup'] as const;
const say = {
  myVisits: 'Your visits', myDay: 'Your day', team: 'CleanGuys today',
  onTheWay: 'On the way', yourCrew: 'Your crew', crewComing: 'Your crew is on the way', bookedFor: 'Booked for {time}', crewWorking: 'Your crew is working', job: 'Job {ref}', working: 'Working', atYours: 'At your place',
  nextVisit: 'Next visit', quote: 'Quote {ref}', ready: 'Ready for your answer', quoteReady: 'Quote ready', noVisits: 'No other visits booked',
  goTo: 'On the way to the job', onSite: 'On site', clockedIn: 'Clocked in', notClockedIn: 'Not clocked in yet', nextJob: 'Next job', offer: 'Job offer', newOffer: 'New offer', answerBy: 'Answer by {time}', offers: 'Offers waiting', noJobs: 'No other jobs booked',
  jobsToday: 'jobs today', oneToday: 'job today', requests: 'New requests', noCrew: 'Jobs with no crew', payouts: 'Payouts to approve', noneToday: 'Nothing is waiting', service: 'Service',
  late: '{n} late', offersOpen: '{n} offers', oneOffer: '1 offer', toAnswer: '{n} to answer',
  dayName: 'Jobs today', quotesName: 'Waiting quotes', week: 'This week', oneWeek: 'job this week', jobsWeek: 'jobs this week', withClient: 'With the client', noOffers: 'No offer is waiting'
} as const;
export const VOCAB: Vocab = { phrases: say, items: SERVICES };
const t = sayer(VOCAB, say.service);
const clock = timeWords('America/Toronto');
const serviceOf = (s: string) => ((SERVICES as readonly string[]).includes(s) ? s : say.service);

export interface GlanceJob { id: string; number: string; service: string; status: string; at: string | null; timed: boolean; since: string | null; clocked: boolean; late: boolean }
export type GlanceFacts =
  | { kind: 'client'; jobs: GlanceJob[]; quotes: Array<{ number: string; expires_at: string }> }
  | { kind: 'crew'; jobs: GlanceJob[]; week: number; offers: Array<{ id: string; job_id: string; expires_at: string; service: string }> }
  | { kind: 'staff'; role: string; jobs: GlanceJob[]; today: number; running: number; late: number; sent: number; requests: number; no_crew: number; payouts: number }
  /** Access ended: the phone shows nothing. */
  | { kind: 'none' };

const when = (j: GlanceJob, now: number): string => {
  if (!j.at) return '';
  const day = clock.day(j.at, now);
  return day === 'Today' && j.timed ? clock.clock(j.at) : day;
};
const ahead = (iso: string | null, now: number) => (iso && Date.parse(iso) > now ? iso : null);
const most = (n: number) => String(Math.min(n, 9999));
/** The one thing that needs somebody, in the corner of the widget. */
const lateChip = (n: number): Board['chip'] => (n > 0 ? { text: t('late', { n: Math.min(n, 999) }), tone: 'bad' } : undefined);
const jobRow = (j: GlanceJob, now: number, path: string, tone: GlanceTone = 'quiet'): BoardRow =>
  ({ title: t('job', { ref: j.number }), note: serviceOf(j.service), time: when(j, now), icon: 'job', tone, path });

function client(f: Extract<GlanceFacts, { kind: 'client' }>, now: number): { board: Board | null; live: Live[] } {
  const at = (j: GlanceJob) => `/account/jobs/${j.id}`;
  const [first, ...rest] = f.jobs;
  const quotes: BoardRow[] = f.quotes.map((q) => ({ title: t('quote', { ref: q.number }), note: say.ready, time: '', icon: 'done', tone: 'good', path: '/account' }));
  const live: Live[] = f.jobs.filter((j) => j.status === 'en_route' || j.status === 'in_progress').map((j) => (j.status === 'en_route'
    // the booked time is what the client knows, so the clock counts down to it and says so; there is no arrival estimate to show
    ? { kind: 'visit', id: j.id, icon: 'route', title: say.crewComing, step: j.timed && j.at ? t('bookedFor', { time: clock.clock(j.at) }) : t('job', { ref: j.number }), short: say.onTheWay, startsAt: null, endsAt: j.timed ? ahead(j.at, now) : null, staleAt: j.since ? new Date(Date.parse(j.since) + 4 * 3600_000).toISOString() : null, path: at(j) }
    : { kind: 'visit', id: j.id, icon: 'home', title: say.crewWorking, step: t('job', { ref: j.number }), short: say.working, startsAt: j.since, endsAt: null, staleAt: null, path: at(j) }));
  if (!first && !quotes.length) return { board: null, live };
  const lead: Board['lead'] = !first ? { value: say.quoteReady, label: say.ready, icon: 'done', tone: 'good', until: null, path: '/account' }
    : first.status === 'en_route' ? { value: say.onTheWay, label: say.yourCrew, icon: 'route', tone: 'brand', until: first.timed ? ahead(first.at, now) : null, path: at(first) }
      : first.status === 'in_progress' ? { value: say.working, label: say.atYours, icon: 'home', tone: 'good', until: null, path: at(first) }
        : { value: when(first, now), label: say.nextVisit, icon: 'calendar', tone: 'brand', until: null, path: at(first) };
  return { board: { title: say.myVisits, path: first ? at(first) : '/account', lead, rows: [...(first ? [jobRow(first, now, at(first), 'brand')] : []), ...quotes, ...rest.map((j) => jobRow(j, now, at(j)))].slice(0, 3), nothing: say.noVisits,
    chip: first && quotes.length ? { text: t('toAnswer', { n: quotes.length }), tone: 'warn' } : undefined }, live };
}

function crew(f: Extract<GlanceFacts, { kind: 'crew' }>, now: number): { board: Board | null; more?: BoardChoice[]; live: Live[] } {
  const at = (j: { id: string }) => `/subcontractor/jobs/${j.id}`;
  const [first, ...rest] = f.jobs;
  const offers: BoardRow[] = f.offers.map((o) => ({ title: say.offer, note: serviceOf(o.service), time: when({ at: o.expires_at, timed: true } as GlanceJob, now), icon: 'alert', tone: 'warn', path: '/subcontractor' }));
  const live: Live[] = [
    ...f.jobs.filter((j) => j.status === 'in_progress' || j.clocked).map((j): Live => ({ kind: 'job', id: j.id, icon: 'job', title: t('job', { ref: j.number }), step: j.clocked ? say.clockedIn : say.notClockedIn, short: say.onSite, startsAt: j.since, endsAt: null, staleAt: null, path: at(j) })),
    ...f.jobs.filter((j) => j.status === 'en_route' && !j.clocked).map((j): Live => ({ kind: 'job', id: j.id, icon: 'route', title: say.goTo, step: j.timed && j.at ? t('bookedFor', { time: clock.clock(j.at) }) : t('job', { ref: j.number }), short: say.onTheWay, startsAt: null, endsAt: j.timed ? ahead(j.at, now) : null, staleAt: null, path: at(j) })),
    ...f.offers.map((o): Live => ({ kind: 'offer', id: o.id, icon: 'alert', title: say.offer, step: t('answerBy', { time: when({ at: o.expires_at, timed: true } as GlanceJob, now) }), short: say.newOffer, startsAt: null, endsAt: o.expires_at, staleAt: o.expires_at, path: '/subcontractor' }))
  ];
  if (!first && !offers.length) return { board: null, live };
  const lead: Board['lead'] = !first ? { value: String(offers.length), label: say.offers, icon: 'alert', tone: 'warn', until: ahead(f.offers[0]!.expires_at, now), path: '/subcontractor' }
    : first.status === 'in_progress' || first.clocked ? { value: say.onSite, label: t('job', { ref: first.number }), icon: 'job', tone: 'good', until: null, path: at(first) }
      : first.status === 'en_route' ? { value: say.onTheWay, label: t('job', { ref: first.number }), icon: 'route', tone: 'brand', until: first.timed ? ahead(first.at, now) : null, path: at(first) }
        : { value: when(first, now), label: say.nextJob, icon: 'job', tone: 'brand', until: first.timed && first.at && Date.parse(first.at) - now < 12 * 3600_000 ? ahead(first.at, now) : null, path: at(first) };
  const jobs = f.jobs.map((j, i) => jobRow(j, now, at(j), j.late ? 'bad' : i ? 'quiet' : 'brand'));
  const chip = lateChip(f.jobs.filter((j) => j.late).length);
  const offersChip: Board['chip'] = offers.length ? { text: offers.length === 1 ? say.oneOffer : t('offersOpen', { n: offers.length }), tone: 'warn' } : undefined;
  const board: Board = { title: say.myDay, path: first ? at(first) : '/subcontractor', lead, rows: [...jobs.slice(0, 1), ...offers, ...jobs.slice(1)].slice(0, 3), nothing: say.noJobs, chip: chip ?? (first ? offersChip : undefined) };
  const more: BoardChoice[] = [
    ...(first ? [{ name: say.nextJob, board: { ...board, rows: jobs.slice(0, 3), chip } }] : []),
    { name: say.week, board: { title: say.week, path: '/subcontractor/calendar', lead: { value: most(f.week), label: f.week === 1 ? say.oneWeek : say.jobsWeek, icon: 'calendar', tone: 'brand', until: null, path: '/subcontractor/calendar' }, rows: jobs.slice(0, 3), nothing: say.noJobs, chip } },
    { name: say.offers, board: { title: say.offers, path: '/subcontractor', lead: { value: most(offers.length), label: say.offers, icon: 'alert', tone: offers.length ? 'warn' : 'quiet', until: offers.length ? ahead(f.offers[0]!.expires_at, now) : null, path: '/subcontractor' }, rows: offers.slice(0, 3), nothing: say.noOffers, chip } }
  ];
  return { board, more, live };
}

function staff(f: Extract<GlanceFacts, { kind: 'staff' }>, now: number): { board: Board; more: BoardChoice[]; live: Live[] } {
  const works = (...roles: string[]) => f.role === 'admin' || roles.includes(f.role);
  const count = (n: number, title: string, icon: BoardRow['icon'], tone: GlanceTone, path: string, mine: boolean): BoardRow[] => (n > 0 && mine ? [{ title, note: '', time: most(n), icon, tone, path }] : []);
  const jobs = f.jobs.map((j) => jobRow(j, now, `/staff/jobs/${j.id}`));
  const chip = works('dispatch') ? lateChip(f.late) : undefined;
  const rows = [
    ...count(f.requests, say.requests, 'person', 'brand', '/staff/leads', works('sales')),
    ...count(f.no_crew, say.noCrew, 'alert', 'bad', '/staff/jobs', works('dispatch')),
    ...count(f.payouts, say.payouts, 'done', 'warn', '/staff/payouts', works('finance')),
    ...jobs
  ].slice(0, 3);
  const day: Board = { title: say.team, path: '/staff', lead: { value: most(f.today), label: f.today === 1 ? say.oneToday : say.jobsToday, icon: 'calendar', tone: f.running ? 'good' : 'brand', until: null, path: '/staff/jobs' }, rows, nothing: say.noneToday, chip };
  // one list of the role's work, its number first
  const list = (name: string, n: number, label: string, icon: BoardRow['icon'], tone: GlanceTone, path: string, under: BoardRow[]): BoardChoice =>
    ({ name, board: { title: name, path, lead: { value: most(n), label, icon, tone: n ? tone : 'quiet', until: null, path }, rows: under, nothing: say.noneToday, chip } });
  const more = [
    { name: say.dayName, board: { ...day, rows: jobs } },
    ...(works('sales') ? [list(say.quotesName, f.requests, say.requests, 'person', 'brand', '/staff/leads', count(f.sent, say.withClient, 'clock', 'quiet', '/staff/quotes', true))] : []),
    ...(works('dispatch') ? [list(say.noCrew, f.no_crew, say.noCrew, 'alert', 'bad', '/staff/jobs', [])] : []),
    ...(works('finance') ? [list(say.payouts, f.payouts, say.payouts, 'done', 'warn', '/staff/payouts', [])] : [])
  ];
  return { board: day, more, live: [] };
}

/** The phone's view of one person, with everything that may not be on a Lock Screen taken out. */
export function glanceView(f: GlanceFacts, now = Date.now()): { view: GlanceView; refused: string[] } {
  const v = f.kind === 'none' ? { board: null, live: [] } : f.kind === 'client' ? client(f, now) : f.kind === 'crew' ? crew(f, now) : staff(f, now);
  return safeGlance({ at: new Date(now).toISOString(), ...v }, VOCAB);
}

/** The card's colours when the server starts it (the app's own: apps/cleanguys-native/src/brand.ts; a test keeps them the same). */
const dark = { bg: '#142120', card: '#1B2D2B', text: '#ECF4F3', dim: '#A6B9B6', brand: '#2BB5AC', good: '#6FCF9F', warn: '#F0A060', bad: '#F08A80' };
const light = { bg: '#FFFFFF', card: '#E8F1F1', text: '#000000', dim: '#4F625F', brand: '#007C7A', good: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' };
export const LOOK: GlanceLook = { name: 'CleanGuys', scheme: 'cleanguys', symbol: 'sparkles', light, dark };
/** The first app version that can draw a card. */
export const GLANCE_MIN_APP = '1.1.0';
