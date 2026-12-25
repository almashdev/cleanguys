// The site the app reads in the Simulator check of its widgets (REQ-120; .github/workflows/widget-shots.yml, and
// almashdev/almash scripts/native-widgets.mjs says what is exported here). Made-up jobs only. The words come from the real site
// code, src/features/mobile/glance-view.ts, so the pictures show what a person would see. One crew sign-in stands for everyone:
// the widget and the card draw what the site answers, whoever's day it is.
import { createServer } from 'node:http';
import { glanceView } from '../../../src/features/mobile/glance-view.ts';

const MIN = 60_000;
const at = (m) => new Date(Date.now() + m * MIN).toISOString();
const job = (n, service, status, m, more = {}) => ({ id: `job-${n}`, number: `CG-${n}`, service, status, at: at(m), timed: true, since: null, clocked: false, late: false, ...more });
const later = () => [job(1043, 'Gutter Cleaning', 'scheduled', 26 * 60), job(1050, 'Pressure Washing', 'scheduled', 74 * 60)];
const DAYS = {
  'crew-on-site': () => ({ kind: 'crew', jobs: [job(1042, 'Window Cleaning', 'in_progress', -40, { since: at(-38), clocked: true }), ...later()], week: 3, offers: [] }),
  'crew-driving': () => ({ kind: 'crew', jobs: [job(1042, 'Window Cleaning', 'en_route', 35, { since: at(-5) }), ...later()], week: 3, offers: [{ id: 'offer-1', job_id: 'job-1060', expires_at: at(180), service: 'Snow Removal' }] }),
  // the first job's time is over and nobody set off: the mark in the corner
  'crew-late': () => ({ kind: 'crew', jobs: [job(1042, 'Window Cleaning', 'assigned', -45, { late: true }), ...later()], week: 3, offers: [] }),
  'crew-offer': () => ({ kind: 'crew', jobs: [], week: 0, offers: [{ id: 'offer-1', job_id: 'job-1060', expires_at: at(180), service: 'Snow Removal' }] }),
  client: () => ({ kind: 'client', jobs: [job(1042, 'Window Cleaning', 'en_route', 25, { since: at(-5) }), job(1050, 'Gutter Cleaning', 'scheduled', 74 * 60)], quotes: [{ number: 'Q-2031', expires_at: at(5000) }] }),
  admin: () => ({ kind: 'staff', role: 'admin', jobs: later(), today: 12, running: 3, late: 2, sent: 5, requests: 4, no_crew: 2, payouts: 6 }),
  nothing: () => ({ kind: 'crew', jobs: [], week: 0, offers: [] })
};
export const signIn = `subcontractor/sign-in/${'s'.repeat(40)}`;
export const menu = 'Today|Jobs|Calendar|Earnings';
export const people = [
  { who: 'crew-on-site', home: 'On site|Job CG-1042', live: 'Job CG-1042' },
  { who: 'crew-driving', home: 'On the way|Job offer', live: 'On the way to the job' },
  { who: 'crew-late', home: 'Next job|1 late', live: null },
  { who: 'crew-offer', home: 'Offers waiting', live: 'Job offer' },
  { who: 'client', home: 'On the way|Your crew', live: 'Your crew is on the way' },
  { who: 'admin', home: 'jobs today|New requests|2 late', live: null },
  { who: 'nothing', home: 'All clear', live: null }
];

// the first tab of the app is the site's home page: a short one, in the shape of src/features/site-pages/doc.ts
const HERO = { chip: 'Serving the GTA', titleLead: 'Exterior property services you can', titleAccent: 'count on', lead: 'Windows, gutters, driveways and yards across Toronto and the GTA.', points: ['Homes and businesses', 'Across the GTA'], estimate: 'Get a Free Estimate' };
const TRUST = ['Homes and businesses', 'Across the GTA'];
const HOME = { path: '/', title: 'CleanGuys', trail: [], blocks: [
  { type: 'hero', eyebrow: HERO.chip, title: HERO.titleLead, accent: HERO.titleAccent, lead: HERO.lead, points: [...HERO.points], actions: [{ label: HERO.estimate, href: '/quote', kind: 'primary' }] },
  { type: 'chips', items: TRUST.map((label) => ({ label })) }
] };
const crewRow = (j) => ({ id: j.id, job_number: j.number, status: j.status, service: j.service, city: 'Toronto', date: j.at.slice(0, 10), start: '09:00', end: '11:00', payout_cents: 18000 });
export async function serve(port) {
  let who = people[0].who;
  const answers = {
    '/meta': () => ({ version: 1, min_build: 1, site: 'https://cleanguys.ca', help: '', privacy: '', terms: '', create_account: '', services: [] }),
    '/pages/home': () => HOME,
    '/auth/crew/finish': () => ({ token: 'saved-crew-token', expires_in_days: 30 }),
    '/crew/home': () => { const f = DAYS[who](); const jobs = f.kind === 'crew' ? f.jobs.map(crewRow) : []; return { company: { name: 'Example Crew', status: 'active' }, offers: [], today: jobs.slice(0, 1), upcoming: jobs.slice(1) }; },
    '/crew/glance': () => { const v = glanceView(DAYS[who]()); if (v.refused.length) console.log(`::error::${who}: ${v.refused.join('; ')}`); return { view: v.view, showing: null, seen: [] }; }
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace('/api/m/v1', '');
    console.log(`${req.method} ${path}${answers[path] ? '' : ' (no saved answer)'}`);
    // an error the app reports is a line of the run's log
    if (path === '/api/client-error') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { console.log(`::error::the app reported ${b.slice(0, 1500)}`); res.end('{}'); }); return; }
    req.resume(); res.setHeader('content-type', 'application/json');
    // as the real site: a path without an answer is a refusal, never an empty page that the app cannot draw
    if (!answers[path]) { res.statusCode = 404; res.end(JSON.stringify({ ok: false, code: 'not_found', error: 'That was not found.' })); return; }
    res.end(JSON.stringify({ ok: true, data: answers[path]() }));
  });
  await new Promise((r) => { server.listen(port, r); });
  return { port: server.address().port, show: (w) => { who = w; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
