#!/usr/bin/env node
// The app walk: opens every screen of the phone app as every person who uses it, on the web build of the real app against
// a local site and database, and fails on a script error, an empty screen, a screen that did not load, a target too small to
// press or sideways scroll (words outside a <Text> are src/text.test.ts's job).
// Then it does the main jobs of a client, a crew, sales and an Admin by hand and fails when one does not go through. It never talks to the live site.
//
//   scripts/walk.mjs [--out DIR] [--only client,crew] [--size iphone,duo-open] [--pages quote,jobs] [--dark] [--text 1.4] [--skip-export] [--keep | --attach]
//
// A size is a name of SIZES below (an iPhone, an iPad, an iPhone Duo in each shape, each with the edges the phone keeps for itself)
// or WIDTHxHEIGHT. --size all walks every name. --text makes every word larger, as the phone's own setting does. --pages opens
// only the pages whose path has one of the words. --only flows,client runs only the hand-made jobs of that person; --only none runs nothing.
//
// --keep leaves the site and the app running after the walk; --attach then walks again on them, without the long start (a
// new export of the app is picked up).
//
// Needs: PostgreSQL programs, `npm ci` here and in the repo root, and the site's build (.next/standalone, `npx next build`).
// Ports and database: CLEANGUYS_LOCAL_PORT, CLEANGUYS_LOCAL_DIR, PORT (site), FAKE_HUB_PORT; the walk uses its own database
// cleanguys_walk and drops nothing else. Pictures land in --out (default /tmp/cg-walk), one per screen, person and size.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessToken, startFakeAuth } from './walk/fake-auth.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const ROOT = path.resolve(APP, '../..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);
const OUT = path.resolve(arg('out', '/tmp/cg-walk')); const WEB = path.join(OUT, 'web'); const SITELOG = path.join(OUT, 'site.log');
const PORT = Number(process.env.PORT ?? 3103); const HUB = Number(process.env.FAKE_HUB_PORT ?? 3193); const DBPORT = process.env.CLEANGUYS_LOCAL_PORT ?? '54403';
const AUTH = PORT + 200; const STATIC = PORT + 300;
const DBNAME = 'cleanguys_walk'; const DB = `postgresql://postgres@127.0.0.1:${DBPORT}/${DBNAME}`;
const only = arg('only', '').split(',').filter(Boolean);
/** Width, height, then what the phone keeps for itself: top, right, bottom, left. In points. */
const SIZES = {
  iphone: [390, 844, 47, 0, 34, 0], small: [360, 640, 0, 0, 0, 0], 'iphone-side': [844, 390, 0, 47, 21, 47],
  'duo-folded': [466, 678, 0, 84, 34, 0], 'duo-open': [951, 669, 0, 84, 34, 0], 'duo-tall': [669, 951, 82, 0, 34, 0], 'duo-beside': [469, 669, 0, 0, 34, 0],
  ipad: [1024, 1366, 24, 0, 20, 0], 'ipad-side': [1366, 1024, 24, 0, 20, 0]
};
const sizeOf = (n) => { const v = SIZES[n] ?? (/^\d+x\d+$/.test(n) ? [...n.split('x').map(Number), 0, 0, 0, 0] : null); if (!v) { console.error(`no size ${n}: ${Object.keys(SIZES).join(', ')} or WIDTHxHEIGHT`); process.exit(2); } const [width, height, top, right, bottom, left] = v; return { name: n, width, height, insets: { top, right, bottom, left } }; };
const picked = arg('size', 'iphone,small'); const sizes = (picked === 'all' ? Object.keys(SIZES) : picked.split(',')).map(sizeOf);
const TEXT = Number(arg('text', 1)); const pages = arg('pages', '').split(',').filter(Boolean);
const env = { ...process.env, CLEANGUYS_LOCAL_DB: DBNAME, FAKE_HUB_PORT: String(HUB), APP_URL: `http://localhost:${PORT}`, HUB_INTERNAL_URL: `http://127.0.0.1:${HUB}`, HUB_PUBLIC_URL: `http://127.0.0.1:${HUB}`, CAREERS_FEED_URL: `http://127.0.0.1:${HUB}`,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${AUTH}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'walk-anon', SUPABASE_SERVICE_ROLE_KEY: 'walk-service' };
const key = (r) => `walk-${r}`.padEnd(43, '0');

// ---------------------------------------------------------------- the screens of each person
const PUBLIC = ['', 'services', 'services/window-cleaning', 'services/window-cleaning/toronto', 'locations/toronto', 'areas', 'commercial', 'about', 'careers', 'contact', 'faq', 'answers', 'answers/window-cleaning-houses-toronto', 'how-it-works', 'guide', 'privacy', 'terms', 'cancellation-policy', 'blog', 'notes', 'in', 'in/canada-ontario-toronto', 'get/gutter-cleaning/in/canada-ontario-toronto', 'versus/gutter-cleaning/pressure-washing', 'become-a-subcontractor', 'link-expired', 'unsubscribe', 'search', 'quote', 'gift-cards'];
const STAFF = ['', 'jobs', 'leads', 'quotes', 'todos', 'live', 'unanswered', 'inbox', 'chat', 'search', 'listings', 'social', 'schedule', 'subcontractors', 'reviews', 'company-documents', 'documents', 'supplier-prices', 'check-ins', 'incidents', 'kpis', 'payments', 'invoices', 'statements', 'expenses', 'tips', 'payouts', 'accounting', 'approvals', 'disputes', 'data-checks', 'visitors', 'seo', 'games', 'alerts', 'guide', 'academy', 'work-chats', 'bug-reports', 'promos', 'referrals', 'crew-leads', 'gift-cards', 'no-access'];
const ADMIN = ['', 'jobs', 'customers', 'merge', 'financials', 'fleets', 'invoices', 'services', 'audit', 'logs', 'payouts', 'settings', 'sites', 'agreements', 'staff-access', 'self-healing', 'reply-channels', 'files', 'lens', 'academy', 'deck', 'investors'];
/** The main screens of each person in the look on a Simulator; the first six where nothing is said. */
const SIM = { visitor: ['services', 'services/window-cleaning', 'how-it-works', 'faq', 'contact', 'quote', 'gift-cards'], client: ['account/request', 'account/history', 'account/documents', 'account/settings', 'account/jobs/*'], crew: ['subcontractor/jobs', 'subcontractor/jobs/*', 'subcontractor/earnings', 'subcontractor/statements', 'subcontractor/calendar'],
  admin: ['admin', 'admin/jobs', 'admin/customers', 'admin/financials', 'admin/settings', 'staff/schedule', 'staff/jobs/*', 'staff/live'], sales: ['staff/leads', 'staff/leads/*', 'staff/quotes/*', 'staff/referrals', 'staff/inbox'], dispatch: ['staff/jobs', 'staff/jobs/*', 'staff/schedule', 'staff/incidents', 'staff/subcontractors'], finance: ['staff/payments', 'staff/payouts', 'staff/gift-cards', 'staff/disputes', 'staff/accounting'] };
/** The staff menu's rule: which pages a role opens (src/api/staff.ts MENU, read here so the two cannot drift). */
async function people(ids) {
  const { menuFor } = await import(path.join(APP, 'src/api/staff.ts'));
  const staff = (role) => {
    const may = new Set(menuFor(role).map((m) => m.href));
    const list = STAFF.map((p) => `staff${p ? `/${p}` : ''}`).filter((p) => role === 'admin' || may.has(`/${p}`));
    const jobs = [`staff/jobs/${ids.today}`, `staff/jobs/${ids.done}`]; const subs = [`staff/subcontractors/${ids.company}`];
    return [...list, ...(may.has('/staff/jobs') ? jobs : []), ...(may.has('/staff/leads') ? [`staff/leads/${ids.lead}`, `staff/leads/${ids.lead_many}`, `staff/quotes/${ids.quote}`] : []), ...subs, ...(may.has('/staff/crew-leads') ? [`staff/crew-leads?id=${ids.crew_lead}`] : []), ...(may.has('/staff/referrals') ? [`staff/referrals?id=${ids.partner}`] : []), ...(may.has('/staff/disputes') ? [`staff/disputes/${ids.dispute}`] : []),
      ...(role === 'admin' ? [...ADMIN.map((p) => `admin${p ? `/${p}` : ''}`), `admin/jobs/${ids.done}`] : [])];
  };
  const as = (roles, tokens, fns = '') => ({ 'cleanguys.cookies': 'essential', 'cleanguys.roles': roles, ...(fns ? { 'cleanguys.fns': fns } : {}), ...tokens });
  return {
    visitor: { store: { 'cleanguys.cookies': 'essential' }, home: true, paths: PUBLIC },
    links: { store: { 'cleanguys.cookies': 'essential' }, paths: [`q/${ids.quote_token}`, `invoice/${ids.invoice_token}`, `invoice/${ids.paid_invoice_token}`, `tip/${ids.tip_token}`, `review/${ids.review_token}`, `my-request/${ids.request_token}`, `my-request/${ids.request_many}`, `refer/${ids.partner_token}`, `refer/${ids.finder_token}`] },
    client: { store: as('client', { 'cleanguys.token.client': accessToken('nia@example.test'), 'cleanguys.refresh': 'x' }), home: true, paths: ['account', 'account/request', 'account/history', 'account/notifications', 'account/guide', 'account/settings', 'account/documents', `account/jobs/${ids.today}`, `account/jobs/${ids.soon}`, `account/jobs/${ids.done}`, `account/jobs/${ids.paid}`] },
    crew: { store: as('crew', { 'cleanguys.token.crew': key('crew') }), home: true, paths: ['subcontractor', 'subcontractor/jobs', `subcontractor/jobs/${ids.today}`, `subcontractor/jobs/${ids.offer}`, `subcontractor/jobs/${ids.done}`, 'subcontractor/earnings', 'subcontractor/statements', 'subcontractor/calendar', 'subcontractor/onboarding', 'subcontractor/guide', 'subcontractor/site'] },
    fleet: { store: as('fleet', { 'cleanguys.token.fleet': key('fleet') }), home: true, paths: [`fleet/jobs/${ids.today}`, 'fleet/account'] },
    investor: { store: as('investor', { 'cleanguys.token.investor': key('investor') }), home: true, paths: ['investor/documents', 'investor/updates'] },
    ...Object.fromEntries(['admin', 'sales', 'dispatch', 'finance'].map((r) => [r, { store: as('staff', { 'cleanguys.token.staff': key(r) }, r), home: true, paths: staff(r) }]))
  };
}

// ---------------------------------------------------------------- the local stack
const procs = [];
const stop = () => { for (const p of procs) { try { p.kill(); } catch { /* gone */ } } };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const sh = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { cwd: ROOT, env, encoding: 'utf8', ...o }); if (r.status !== 0) { console.error(`${cmd} ${args.join(' ')} failed\n${(r.stdout ?? '').slice(-2000)}\n${(r.stderr ?? '').slice(-3000)}`); process.exit(2); } return r.stdout; };
const waitFor = async (url) => {
  let last = 'nothing'; const end = Date.now() + 90_000;
  while (Date.now() < end) {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch((e) => { last = String(e.cause ?? e); return null; });
    if (r?.ok) return; if (r) last = `${r.status} ${(await r.text()).slice(0, 300)}`; // 503 with two schema numbers: the site was built for another database
    await new Promise((d) => setTimeout(d, 500));
  }
  console.error(`no good answer from ${url}, the last was: ${last}\n${existsSync(SITELOG) ? readFileSync(SITELOG, 'utf8').slice(-3000) : ''}`); process.exit(2);
};

mkdirSync(OUT, { recursive: true });
if (!flag('skip-export') || !existsSync(path.join(WEB, 'index.html'))) sh('npx', ['expo', 'export', '-p', 'web', '--output-dir', WEB], { cwd: APP, env: { ...env, CI: '1', EXPO_NO_TELEMETRY: '1' } });
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('@playwright/test');
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' })); // Playwright's own browser, else the installed Chrome
const IDS = path.join(OUT, 'ids.json'); let ids, auth, files;
if (flag('attach')) ids = JSON.parse(readFileSync(IDS, 'utf8'));
else {
  if (!existsSync(path.join(ROOT, '.next/standalone/server.js'))) { console.error('Build the site first: npx next build'); process.exit(2); }
  sh('bash', ['scripts/local-db.sh', 'reset']);
  ids = JSON.parse(sh('psql', ['-X', '-q', '-At', DB, '-f', path.join(APP, 'scripts/walk/seed.sql')]).trim().split('\n').pop());
  procs.push(spawn('node', ['--experimental-strip-types', '--no-warnings', 'tests/tools/fake-hub.mjs'], { cwd: ROOT, env, stdio: 'ignore' }));
  auth = await startFakeAuth(AUTH, DB);
  procs.push(spawn('bash', ['scripts/serve-local.sh', String(PORT)], { cwd: ROOT, env, stdio: ['ignore', openSync(SITELOG, 'w'), openSync(SITELOG, 'a')] }));
  await waitFor(`http://127.0.0.1:${PORT}/api/health`);
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };
  let person = 'visitor'; const errors = [];
  files = createServer(async (req, res) => { // the exported app; an unknown path is the app itself, as a phone opens a link
    const u = new URL(req.url, 'http://x');
    // what the app on a Simulator would post to the site's error list: kept here, read by scripts/sim/look.mjs
    if (u.pathname === '/__errors') { let b = ''; for await (const d of req) b += d; if (b) errors.push(JSON.parse(b)); res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(errors)); return; }
    // the app on a Simulator asks who to sign in (scripts/sim): made-up people of this stack, on this machine only
    if (u.pathname.startsWith('/__p')) {
      const everyone = await people(ids); const who = u.searchParams.get('who'); if (who && everyone[who]) person = who;
      const main = (w) => everyone[w].paths.filter(Boolean).filter((x, i) => SIM[w] ? SIM[w].some((m) => x === m || m.endsWith('*') && x.startsWith(m.slice(0, -1))) : i < 6);
      const say = u.pathname === '/__people' ? Object.fromEntries(Object.keys(everyone).map((w) => [w, main(w)])) : { store: everyone[person].store };
      res.writeHead(who && !everyone[who] ? 404 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(say)); return;
    }
    const p = path.join(WEB, decodeURIComponent(u.pathname)); const f = p.startsWith(WEB) && existsSync(p) && statSync(p).isFile() ? p : path.join(WEB, 'index.html');
    let body; try { body = readFileSync(f); } catch { res.writeHead(503).end(); return; } // the app is being exported again
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); res.end(body);
  }).listen(STATIC, '127.0.0.1');

  // two photos on the crew's finished work, sent the way the crew's phone sends them
  async function photo(label, a, b) {
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await p.setContent(`<body style="margin:0;height:600px;background:linear-gradient(${a},${b});display:grid;place-items:center;font:700 64px sans-serif;color:#fff">${label}</body>`);
    const s = await p.screenshot({ type: 'jpeg', quality: 70 }); await p.close(); return s.toString('base64');
  }
  for (const [job, kind, a, b] of [[ids.today, 'before', '#7a8a86', '#4f625f'], [ids.today, 'after', '#2bb5ac', '#007c7a']]) {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/m/v1/crew/jobs/${job}/photo`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key('crew')}` }, body: JSON.stringify({ kind, data: await photo(kind === 'before' ? 'Before' : 'After', a, b) }) });
    if (!r.ok) console.log(`note: the ${kind} photo was not kept: ${await r.text()}`);
  }
  writeFileSync(IDS, JSON.stringify(ids));
}

// ---------------------------------------------------------------- the walk
const API = 'https://cleanguys.ca/api/m/v1';
const all = await people(ids); const report = []; let seen = 0;
const words = /did not load|Too many tries|You are offline|Something went wrong|This page did not open|This part could not be shown|Sign in again|sign-in ended|could not be shown|[Pp]age not found|That was not found|undefined|NaN|\[object/;
const calm = () => sh('psql', ['-X', '-q', DB, '-c', 'delete from app.rate_limit_hits']); // no person opens sixty pages a minute
/** The parts of the window the phone keeps for itself (the camera, the home bar, the free strip of an iPhone Duo). */
async function edges(tab, { insets }) { const cdp = await tab.context().newCDPSession(tab); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets }); }
/** The window turned into another one while the app runs: a phone folded, opened or turned. */
async function become(tab, size) { await tab.setViewportSize({ width: size.width, height: size.height }); await edges(tab, size); await tab.waitForTimeout(500); }
/** A phone with this person's sign-ins kept on it; `net.off` takes its signal away. */
async function phone(p, size) {
  const { width, height } = size;
  const net = { off: false };
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: flag('dark') ? 'dark' : 'light', reducedMotion: 'reduce', bypassCSP: true });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, p.store);
  // the app is built for the live API address; here every call goes to the local site
  await ctx.route(`${API}/**`, async (route) => {
    if (net.off) return route.abort();
    const q = route.request(); const h = { ...q.headers() }; delete h.origin; delete h.referer;
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const r = await fetch(q.url().replace(API, `http://127.0.0.1:${PORT}/api/m/v1`), { method: q.method(), headers: h, body: q.method() === 'GET' ? undefined : q.postData() }).catch(() => null);
    if (!r) return route.abort();
    await route.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'application/json', 'access-control-allow-origin': '*' }, body: Buffer.from(await r.arrayBuffer()) }).catch(() => {});
  });
  const tab = await ctx.newPage(); const errs = [];
  await edges(tab, size);
  tab.on('pageerror', (e) => errs.push(`script error: ${e.message.slice(0, 300)}`));
  tab.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errs.push(`console: ${m.text().slice(0, 300)}`); });
  // a covered screen stays in the page behind the open one: only what is really on top counts
  await tab.addInitScript(() => { window.onTop = (e) => { const b = e.getBoundingClientRect(); if (!b.width || !b.height || b.bottom <= 0 || b.top >= innerHeight) return false; const at = document.elementFromPoint(Math.min(Math.max(b.left + b.width / 2, 1), innerWidth - 1), Math.min(Math.max(b.top + b.height / 2, 1), innerHeight - 1)); return Boolean(at && (e.contains(at) || at.contains(e))); }; });
  return { ctx, tab, errs, net };
}
/** What a person would see wrong on the screen that is up. Runs in the page. */
function looks(insets) {
  const on = window.onTop; const box = (e) => e.getBoundingClientRect(); const say = (e) => (e.getAttribute('aria-label') ?? e.innerText ?? '').replace(/\s+/g, ' ').slice(0, 40);
  const leaves = [...document.querySelectorAll('#root *, [aria-modal] *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && on(e));
  const press = [...document.querySelectorAll('[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],a,input,textarea')].filter(on);
  const small = press.filter((e) => { const b = box(e); return (b.height < 43.5 || b.width < 43.5) && !(e.getAttribute('role') === 'link' && getComputedStyle(e).display === 'inline') && e.type !== 'checkbox'; })
    .map((e) => `${say(e)} ${Math.round(box(e).width)}x${Math.round(box(e).height)}`);
  const wide = [...document.querySelectorAll('#root *')].filter((e) => e.children.length === 0 && box(e).right > innerWidth + 1 && on(e)).map((e) => (e.textContent || e.tagName).slice(0, 40));
  // the sides are always kept free; the bottom only by what stands still there, since a page scrolls under it
  const under = [...leaves, ...press].filter((e) => { const b = box(e); return b.right > innerWidth - insets.right + 1 || b.left < insets.left - 1 || b.top < insets.top - 1 && b.bottom > 0 && !e.closest('[data-scroll]') && b.top >= 0 && !scrolls(e); }).map(say);
  function scrolls(e) { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return true; return false; }
  const thin = leaves.filter((e) => { const c = getComputedStyle(e); const line = parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.2; const t = e.innerText.trim(); return t.length > 6 && box(e).height > line * 2.5 && box(e).width < parseFloat(c.fontSize) * 3; }).map(say);
  const cut = leaves.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' || e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).webkitLineClamp !== 'none').map(say);
  // only what shows: words cut off by the edge of a scroller or after their last line are not on the screen
  const frame = (e) => { let [t, u] = [0, innerHeight]; for (let p = e; p; p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible') { t = Math.max(t, box(p).top); u = Math.min(u, box(p).bottom); } return [t, u]; };
  const still = leaves.filter((e) => !e.closest('[data-testid=overlays]')).map((e) => { const r = document.createRange(); r.selectNodeContents(e); const [t, u] = frame(e); return [e, [...r.getClientRects()].map((q) => ({ left: q.left, right: q.right, top: Math.max(q.top, t), bottom: Math.min(q.bottom, u) }))]; }); const over = [];
  for (let i = 0; i < still.length; i++) for (let k = i + 1; k < still.length; k++) {
    const [a, x] = still[i]; const [b, y] = still[k]; if (a.contains(b) || b.contains(a)) continue;
    if (x.some((q) => y.some((z) => Math.min(q.right, z.right) - Math.max(q.left, z.left) > 4 && Math.min(q.bottom, z.bottom) - Math.max(q.top, z.top) > 5))) over.push(`${say(a)} / ${say(b)}`);
  }
  const rgb = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number); return [r, g, b, a]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const pale = leaves.filter((e) => {
    let back = null; let see = 1; for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.backgroundImage !== 'none') return false; const v = rgb(c.backgroundColor); if (!back && v && v[3] > 0.95) back = v; see *= Number(c.opacity); }
    const ink = rgb(getComputedStyle(e).color); if (!ink || see < 0.99) return false; back ??= [255, 255, 255, 1]; // a disabled button is pale on purpose
    const [a, b] = [lum(ink), lum(back)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) < 4.4;
  }).map(say);
  return { text: leaves.map((e) => e.innerText).join(' '), small, wide, under, thin, over, pale, cut };
}
async function walk(who, p, size) {
  const { ctx, tab, errs } = await phone(p, size);
  const look = async (name) => {
    await tab.waitForFunction(() => ![...document.querySelectorAll('[aria-label="Loading"]')].some((e) => window.onTop(e)), null, { timeout: 15000 }).catch(() => errs.push('still loading after 15 s'));
    await tab.waitForTimeout(150);
    if (TEXT !== 1) await tab.evaluate((k) => { for (const e of document.querySelectorAll('#root *')) { if (e.dataset.big || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const c = getComputedStyle(e); e.dataset.big = '1'; e.style.fontSize = `${parseFloat(c.fontSize) * k}px`; if (c.lineHeight !== 'normal') e.style.lineHeight = `${parseFloat(c.lineHeight) * k}px`; } }, TEXT);
    const f = await tab.evaluate(looks, size.insets);
    const found = errs.splice(0);
    const flat = f.text.replace(/\s+/g, ' ');
    if (flat.trim().length < 40) found.push(`empty screen: "${flat.trim()}"`);
    const w = words.exec(flat); if (w) found.push(`says "${flat.slice(Math.max(0, w.index - 40), w.index + 80)}"`);
    if (f.small.length) found.push(`under 44 px: ${[...new Set(f.small)].slice(0, 5).join(' | ')}`);
    for (const [words_, list] of [['past the right edge', f.wide], ['under an edge the phone keeps', f.under], ['one letter a line', f.thin], ['on top of each other', f.over], ['hard to read', f.pale]]) if (list.length) found.push(`${words_}: ${[...new Set(list)].slice(0, 4).join(' | ')}`);
    const file = `${who}-${size.name}${flag('dark') ? '-dark' : ''}${TEXT !== 1 ? '-text' : ''}-${name.replace(/([0-9a-f]{4})[0-9a-f]{4}-[0-9a-f-]{27}/g, '$1').replace(/[^a-z0-9]+/gi, '_') || 'home'}.jpg`;
    await tab.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 70 });
    seen++; report.push({ who, size: size.name, name, file, found, cut: f.cut });
    if (found.length) console.log(`PROBLEM ${who} ${size.name} ${name}\n   ${found.join('\n   ')}`);
  };
  calm();
  if (p.home && !pages.length) {
    const home = async () => { await tab.goto(`http://127.0.0.1:${STATIC}/`); await tab.waitForSelector('[role=tab]', { timeout: 20000 }).catch(() => {}); };
    await home();
    const tabs = await tab.locator('[role=tablist] [role=tab]').count();
    if (tabs < 3) errs.push(`only ${tabs} tabs`);
    for (let i = 0; i < tabs; i++) { const t = tab.locator('[role=tablist]').last().locator('[role=tab]').nth(i); const label = ((await t.getAttribute('aria-label', { timeout: 2000 }).catch(() => null)) ?? String(i)).replace(', open', ''); await t.click({ timeout: 5000 }).catch(() => errs.push(`the ${label} tab could not be pressed`)); await look(`tab ${i} ${label}`); }
    // Settings stand in the bar, or behind its dots where the bar is full
    const cog = tab.getByRole('button', { name: 'Settings', exact: true }).locator('visible=true').first();
    if (await cog.isVisible()) await cog.click(); else { await tab.getByRole('button', { name: 'More', exact: true }).locator('visible=true').first().click(); await tab.getByRole('menuitem', { name: 'Settings', exact: true }).click(); }
    await look('settings');
  }
  for (const u of p.paths) { if (!u || (pages.length && !pages.some((x) => u.includes(x)))) continue; calm(); await tab.goto(`http://127.0.0.1:${STATIC}/${u}`); await tab.waitForFunction(() => [...document.querySelectorAll('[role=button],[role=heading],[role=link],[aria-label="Loading"]')].some((e) => window.onTop(e)), null, { timeout: 20000 }).catch(() => {}); await look(`page ${u}`); }
  await ctx.close();
}
const jobs = only.includes('flows') ? [] : Object.entries(all).filter(([who]) => !only.length || only.includes(who)).flatMap(([who, p]) => sizes.map((s) => [who, p, s]));
await Promise.all([0, 1, 2].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await walk(...j); })); // three at a time

// ---------------------------------------------------------------- the main jobs, done by hand on the same database
const press = (t, name) => t.getByRole('button', { name, exact: true }).locator('visible=true').first().click({ timeout: 8000 });
const says = (t, words) => t.getByText(words).locator('visible=true').first().waitFor({ timeout: 10000 });
const FLOWS = {
  'a client asks for a quote once, and it shows on Home': ['client', async (t) => {
    await t.getByRole('tab', { name: 'Quote' }).click(); await press(t, 'Window Cleaning'); await press(t, 'Gutter Cleaning');
    await press(t, 'Send my request'); await says(t, /We got your request/); if (await t.getByRole('button', { name: 'Send my request' }).locator('visible=true').count()) throw new Error('the form is still there after sending');
    await t.getByRole('tab', { name: 'Home' }).click(); await says(t, /we are preparing your quote/);
  }],
  'a visitor from a partner link: three steps with a price range, and folding the phone keeps the words and the open sheet': ['visitor', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/quote?ref=ab12cd`); await press(t, 'Window Cleaning'); await press(t, 'Next'); await says(t, /to see a price/);
    const street = t.getByLabel('Street address').locator('visible=true').first(); await street.fill('14 Test Lane');
    await press(t, '2'); await t.getByRole('button', { name: /^Preferred date/ }).locator('visible=true').first().click(); const close = t.getByRole('button', { name: 'Close', exact: true }).locator('visible=true').first(); await close.waitFor({ timeout: 5000 });
    await become(t, sizeOf('duo-folded')); if (!await close.isVisible()) throw new Error('folding closed the calendar'); await close.click();
    if (await street.inputValue() !== '14 Test Lane') throw new Error('folding the phone lost the street');
    await become(t, sizeOf('duo-tall')); await become(t, sizeOf('duo-open')); if (await street.inputValue() !== '14 Test Lane') throw new Error('opening the phone lost the street');
    await press(t, 'Next'); if (await t.getByLabel(/^Referral code/).locator('visible=true').first().inputValue() !== 'AB12CD') throw new Error('the code of the link is not in the form');
    await press(t, 'Send my request'); await says(t, 'Add your name.');
  }, 'duo-open'],
  'a list with its page beside it: folding keeps the open lead, its words and the way back': ['sales', async (t) => {
    await t.getByRole('tab', { name: 'Leads' }).click(); const row = t.getByRole('button', { name: /Lee Lead/ }).or(t.getByRole('link', { name: /Lee Lead/ })).locator('visible=true').first(); await row.click();
    const note = t.getByLabel('Add a note').locator('visible=true').first(); await note.fill('Call after five'); if (!await row.isVisible()) throw new Error('the list went away on the open phone');
    await become(t, sizeOf('duo-folded')); if (await note.inputValue() !== 'Call after five') throw new Error('folding lost the note'); if (await row.isVisible()) throw new Error('the list and the page share a folded phone');
    await press(t, 'Back to Leads'); await row.waitFor({ timeout: 5000 }); await become(t, sizeOf('duo-open')); await row.waitFor({ timeout: 5000 });
  }, 'duo-open'],
  'folding keeps the place in a long page': ['admin', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/staff/jobs/${ids.today}`); await says(t, 'Weather on the day');
    const at = () => t.evaluate(() => Math.max(...[...document.querySelectorAll('*')].filter((e) => window.onTop(e) && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollTop)));
    await t.evaluate(() => { const e = [...document.querySelectorAll('*')].filter((x) => window.onTop(x) && /auto|scroll/.test(getComputedStyle(x).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; e.scrollTop = 600; });
    await become(t, sizeOf('duo-folded')); if (await at() < 300) throw new Error(`the page went to ${await at()} of 600`);
  }, 'duo-open'],
  'Finance look a gift card up, and void one only after a check': ['finance', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/staff/gift-cards`); await says(t, /On sale on the website/); await t.getByLabel('Code, number, name or email').locator('visible=true').first().fill('nia@example.test'); await press(t, 'Look up'); await says(t, /Given free by/);
    await press(t, 'Void the card'); await t.getByLabel('Why', { exact: true }).locator('visible=true').first().fill('Made twice'); await press(t, 'Void the card'); await says(t, /the code stops working/); await press(t, 'Confirm'); await says(t, /Voided: Made twice/);
  }],
  'a client reports a problem, books again and opens a receipt': ['client', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/account/jobs/${ids.done}`); await press(t, 'Report a problem'); await press(t, 'Something was missed');
    await t.getByLabel('What is wrong, and where?').locator('visible=true').first().fill('The gutter over the garage is still full.'); await press(t, 'Send the report'); await says(t, 'The gutter over the garage is still full.');
    await press(t, 'Book again'); await says(t, /Your quote comes by email/); await t.goto(`http://127.0.0.1:${STATIC}/account/documents`); await says(t, /Quote/);
  }],
  'the bar at the top: the search narrows a list, the title comes in as the page scrolls, and the arrows switch portals': ['client', async (t) => {
    await t.getByRole('tab', { name: 'History' }).click(); await says(t, 'Past jobs'); const find = t.getByLabel('Search', { exact: true }).locator('visible=true').first();
    await find.fill('no such job'); await t.getByText('Past jobs').locator('visible=true').waitFor({ state: 'detached', timeout: 5000 }).catch(() => { throw new Error('the search kept every row'); });
    await press(t, 'Clear the search'); await says(t, 'Past jobs');
    await t.evaluate(() => { const e = [...document.querySelectorAll('*')].filter((x) => window.onTop(x) && /auto|scroll/.test(getComputedStyle(x).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; e.scrollTop = 200; });
    await t.waitForTimeout(300); if (!await t.evaluate(() => [...document.querySelectorAll('h1')].some((e) => e.innerText === 'History' && e.getBoundingClientRect().top < 110 && e.getBoundingClientRect().top > 0 && Number(getComputedStyle(e.parentElement).opacity) > 0.9))) throw new Error('the small title did not come into the bar');
    await press(t, 'Switch portal'); await t.getByRole('menuitem', { name: 'Public pages' }).click(); await t.getByRole('tab', { name: 'Services' }).waitFor({ timeout: 5000 });
    await press(t, 'Switch portal'); await t.getByRole('menuitem', { name: 'My account' }).click(); await t.getByRole('tab', { name: 'History' }).waitFor({ timeout: 5000 });
  }],
  'no signal: a page opened before still opens and says so': ['client', async (t, net) => {
    net.off = true; await t.getByRole('tab', { name: 'History' }).click(); await says(t, /signal/i); await says(t, 'Past jobs'); net.off = false;
  }],
  'a client signs a quote and comes back to it to pay the deposit': ['visitor', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/q/${ids.quote_token}`); await press(t, /^The date you would like us to come/); await press(t, 'Next month');
    await t.getByRole('button', { name: / 6, 20\d\d$/ }).locator('visible=true').first().click(); await press(t, /^I accept the service terms/); await press(t, 'Continue to the agreement');
    const pad = t.getByLabel('Signature area. Draw your signature with your finger.').locator('visible=true').first(); await pad.scrollIntoViewIfNeeded(); const b = await pad.boundingBox();
    for (const [x, y, x2, y2] of [[0.1, 0.8, 0.3, 0.2], [0.3, 0.5, 0.9, 0.5]]) { await t.mouse.move(b.x + b.width * x, b.y + b.height * y); await t.mouse.down(); await t.mouse.move(b.x + b.width * x2, b.y + b.height * y2, { steps: 12 }); await t.mouse.up(); }
    await t.getByLabel('Type your full name to sign').fill('Nia Test'); await press(t, /^I agree to sign/); await press(t, 'Sign the agreement'); await says(t, /^Last step: the/);
    const held = sh('psql', ['-X', '-q', '-At', DB, '-c', 'select method from app.signature order by signed_at desc limit 1']).trim(); if (held !== 'drawn') throw new Error(`the site holds the signature as "${held}", not as drawn`);
  }],
  'a crew takes an offer and says it is on the way': ['crew', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/jobs/${ids.offer}`); await press(t, 'Accept the job'); await says(t, 'Where and when');
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/jobs/${ids.today}`); await press(t, 'On my way'); await says(t, 'En route');
  }],
  'an app store reviewer opens the made-up company with a code and works its day': ['visitor', async (t) => {
    const code = 'WALKWALK2345'; sh('psql', ['-X', '-q', DB, '-c', `insert into app.crew_demo_code (code_sha256, made_by) select encode(sha256('${code}'), 'hex'), id from app.staff limit 1`]);
    const shot = (n) => t.screenshot({ path: path.join(OUT, `reviewer-${n}.jpg`), type: 'jpeg', quality: 80 });
    await t.getByRole('tab', { name: 'Sign in' }).click(); await t.getByText('Crew company', { exact: true }).locator('visible=true').first().click(); await press(t, 'I have a code'); await shot('code'); await t.getByLabel('Code').locator('visible=true').fill('WRONGWRONG22'); await press(t, 'Sign in'); await says(t, /does not open anything/);
    await t.getByLabel('Code').locator('visible=true').fill('walk walk-2345'); await press(t, 'Sign in'); await says(t, /Example Exterior/); await shot('home');
    const at = (p) => t.goto(`http://127.0.0.1:${STATIC}/subcontractor${p}`), job = (n) => `/jobs/de300000-0000-4000-8000-00000000000${n}`;
    await at(job(3)); await press(t, 'Accept the job'); await says(t, 'Where and when'); await at(job(1)); await press(t, 'On my way'); await says(t, 'En route'); await shot('job');
    for (const p of ['/jobs', '/earnings', '/statements', '/calendar', '/onboarding', '/site', '/guide']) { await at(p); await t.waitForTimeout(1500); if (await t.getByText(/did not open|could not load|went wrong/i).locator('visible=true').count()) throw new Error(`${p} did not open`); await shot(p.slice(1)); }
  }],
  'a crew chooses its working hours from a list, and the day a paper expires a year away from a calendar': ['crew', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/calendar`); await t.getByRole('button', { name: /^Monday from/ }).locator('visible=true').first().click(); await t.getByText('7:30 a.m.', { exact: true }).locator('visible=true').last().click(); await press(t, 'Save the hours'); await t.waitForTimeout(1500);
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/calendar`); await t.getByRole('button', { name: /^Monday from.*7:30/ }).locator('visible=true').first().waitFor({ timeout: 10000 });
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/onboarding`); await t.getByRole('button', { name: /^Expires on/ }).locator('visible=true').first().click(); await press(t, 'A year later'); const next = String(new Date().getFullYear() + 1);
    await says(t, new RegExp(`${next}$`)); await t.getByRole('button', { name: new RegExp(` 15, ${next}$`) }).or(t.getByRole('button', { name: new RegExp(`15.*${next}`) })).locator('visible=true').first().click(); await t.getByRole('button', { name: new RegExp(`^Expires on.*${next}`) }).locator('visible=true').first().waitFor({ timeout: 5000 });
  }],
  'staff finish a To do, and the list gets shorter': ['sales', async (t) => {
    await t.getByRole('tab', { name: 'To do' }).click(); await says(t, /^\d+ open$/); const count = async () => parseInt(await t.getByText(/^\d+ open$/).locator('visible=true').first().innerText(), 10);
    const was = await count(); await press(t, 'Done'); await t.waitForTimeout(1500); if (await count() !== was - 1) throw new Error(`still ${await count()} of ${was} open`);
  }],
  'sales save a quote twice: the form shows what was saved, not the words from before': ['sales', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/staff/quotes/${ids.quote}`); const note = t.getByLabel('Note for the client (optional)').locator('visible=true').first(); await note.waitFor();
    for (const words of ['Bring the long ladder', 'The side gate is open']) {
      await note.fill(words); await press(t, /^Save (the quote|and update)/); await t.waitForTimeout(2500);
      const now = await note.inputValue(); if (now !== words) throw new Error(`the form shows "${now}" after saving "${words}"`);
    }
  }],
  'an Admin changes a saved setting: Save comes with the change and goes after it': ['admin', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/admin/settings`); const rule = t.getByRole('button', { name: /^A refund waits for approval/ }).locator('visible=true').first(); await rule.waitFor();
    if (await t.getByRole('button', { name: 'Save', exact: true }).count()) throw new Error('Save shows before a change');
    await rule.click(); await press(t, 'Daily email'); await press(t, 'Save'); await t.getByRole('button', { name: 'Save', exact: true }).waitFor({ state: 'detached', timeout: 10000 });
  }]
};
let failed = 0;
for (const [name, [who, run, on = 'iphone']] of Object.entries(FLOWS)) {
  if (pages.length || only.includes('none') || (flag('attach') && !only.includes('flows')) || (only.filter((x) => x !== 'flows').length && !only.includes(who))) continue;
  calm(); const { ctx, tab, net, errs } = await phone(all[who], sizeOf(on));
  try { await tab.goto(`http://127.0.0.1:${STATIC}/`); await tab.waitForSelector('[role=tab]'); await run(tab, net); if (errs.length) throw new Error(errs.join('; ')); console.log(`ok: ${name}`); }
  catch (e) { failed++; console.log(`FAILED ${name}\n   ${String(e.message).split('\n')[0]}`); await tab.screenshot({ path: path.join(OUT, `flow-${failed}.jpg`), type: 'jpeg', quality: 70 }); }
  await ctx.close();
}
const bad = report.filter((x) => x.found.length).length;
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(`${seen} screens looked at, ${bad} with a problem. Pictures and report.json in ${OUT}`);
await browser.close(); 
if (flag('keep')) { console.log(`Left running: app http://127.0.0.1:${STATIC}, site http://127.0.0.1:${PORT}. Stop with Ctrl+C.`); await new Promise(() => {}); }
files?.close(); auth?.close(); stop(); process.exit(bad || failed ? 1 : 0);
