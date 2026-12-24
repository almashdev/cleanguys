#!/usr/bin/env node
// The app walk: opens every screen of the phone app as every person who uses it, on the web build of the real app against
// a local site and database, and fails on a script error, an empty screen, a screen that did not load, a target too small to
// press or sideways scroll (words outside a <Text> are src/text.test.ts's job).
// Then it does the main jobs of a client, a crew, sales and an Admin by hand and fails when one does not go through. It never talks to the live site.
//
//   scripts/walk.mjs [--out DIR] [--only client,crew] [--size 390x844,360x640] [--dark] [--skip-export] [--keep | --attach]
//
// --keep leaves the site and the app running after the walk; --attach then walks again on them, without the long start (a
// new export of the app is picked up).
//
// Needs: PostgreSQL programs, `npm ci` here and in the repo root, and the site's build (.next/standalone, `npx next build`).
// Ports and database: CLEANGUYS_LOCAL_PORT, CLEANGUYS_LOCAL_DIR, PORT (site), FAKE_HUB_PORT; the walk uses its own database
// cleanguys_walk and drops nothing else. Pictures land in --out (default /tmp/cg-walk), one per screen, person and size.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessToken, startFakeAuth } from './walk/fake-auth.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const ROOT = path.resolve(APP, '../..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);
const OUT = path.resolve(arg('out', '/tmp/cg-walk')); const WEB = path.join(OUT, 'web');
const PORT = Number(process.env.PORT ?? 3103); const HUB = Number(process.env.FAKE_HUB_PORT ?? 3193); const DBPORT = process.env.CLEANGUYS_LOCAL_PORT ?? '54403';
const AUTH = PORT + 200; const STATIC = PORT + 300;
const DBNAME = 'cleanguys_walk'; const DB = `postgresql://postgres@127.0.0.1:${DBPORT}/${DBNAME}`;
const only = arg('only', '').split(',').filter(Boolean);
const sizes = arg('size', '390x844,360x640').split(',').map((s) => s.split('x').map(Number));
const env = { ...process.env, CLEANGUYS_LOCAL_DB: DBNAME, FAKE_HUB_PORT: String(HUB), APP_URL: `http://localhost:${PORT}`, HUB_INTERNAL_URL: `http://127.0.0.1:${HUB}`, HUB_PUBLIC_URL: `http://127.0.0.1:${HUB}`, CAREERS_FEED_URL: `http://127.0.0.1:${HUB}`,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${AUTH}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'walk-anon', SUPABASE_SERVICE_ROLE_KEY: 'walk-service' };
const key = (r) => `walk-${r}`.padEnd(43, '0');

// ---------------------------------------------------------------- the screens of each person
const PUBLIC = ['', 'services', 'services/window-cleaning', 'services/window-cleaning/toronto', 'locations/toronto', 'areas', 'commercial', 'about', 'careers', 'contact', 'faq', 'how-it-works', 'guide', 'privacy', 'terms', 'cancellation-policy', 'blog', 'notes', 'in', 'in/canada-ontario-toronto', 'get/gutter-cleaning/in/canada-ontario-toronto', 'versus/gutter-cleaning/pressure-washing', 'become-a-subcontractor', 'link-expired', 'unsubscribe', 'search', 'quote'];
const STAFF = ['', 'jobs', 'leads', 'quotes', 'todos', 'live', 'unanswered', 'messages', 'chat', 'search', 'listings', 'social', 'schedule', 'subcontractors', 'reviews', 'company-documents', 'check-ins', 'incidents', 'kpis', 'payments', 'tips', 'payouts', 'accounting', 'approvals', 'disputes', 'data-checks', 'visitors', 'seo', 'games', 'alerts', 'guide', 'academy', 'work-chats', 'bug-reports', 'promos', 'no-access'];
const ADMIN = ['', 'jobs', 'customers', 'financials', 'fleets', 'invoices', 'services', 'audit', 'logs', 'payouts', 'settings', 'sites', 'staff-access', 'self-healing', 'reply-channels', 'lens', 'academy', 'deck', 'investors'];
/** The staff menu's rule: which pages a role opens (src/api/staff.ts MENU, read here so the two cannot drift). */
async function people(ids) {
  const { menuFor } = await import(path.join(APP, 'src/api/staff.ts'));
  const staff = (role) => {
    const may = new Set(menuFor(role).map((m) => m.href));
    const list = STAFF.map((p) => `staff${p ? `/${p}` : ''}`).filter((p) => role === 'admin' || may.has(`/${p}`));
    const jobs = [`staff/jobs/${ids.today}`, `staff/jobs/${ids.done}`]; const subs = [`staff/subcontractors/${ids.company}`];
    return [...list, ...(may.has('/staff/jobs') ? jobs : []), ...(may.has('/staff/leads') ? [`staff/leads/${ids.lead}`, `staff/quotes/${ids.quote}`] : []), ...subs, ...(may.has('/staff/disputes') ? [`staff/disputes/${ids.dispute}`] : []),
      ...(role === 'admin' ? [...ADMIN.map((p) => `admin${p ? `/${p}` : ''}`), `admin/jobs/${ids.done}`] : [])];
  };
  const as = (roles, tokens, fns = '') => ({ 'cleanguys.cookies': 'essential', 'cleanguys.roles': roles, ...(fns ? { 'cleanguys.fns': fns } : {}), ...tokens });
  return {
    visitor: { store: { 'cleanguys.cookies': 'essential' }, home: true, paths: PUBLIC },
    links: { store: { 'cleanguys.cookies': 'essential' }, paths: [`q/${ids.quote_token}`, `invoice/${ids.invoice_token}`, `invoice/${ids.paid_invoice_token}`, `tip/${ids.tip_token}`, `review/${ids.review_token}`, `my-request/${ids.request_token}`] },
    client: { store: as('client', { 'cleanguys.token.client': accessToken('nia@example.test'), 'cleanguys.refresh': 'x' }), home: true, paths: ['account', 'account/request', 'account/history', 'account/notifications', 'account/guide', 'account/settings', `account/jobs/${ids.today}`, `account/jobs/${ids.soon}`, `account/jobs/${ids.done}`] },
    crew: { store: as('crew', { 'cleanguys.token.crew': key('crew') }), home: true, paths: ['subcontractor', 'subcontractor/jobs', `subcontractor/jobs/${ids.today}`, `subcontractor/jobs/${ids.offer}`, `subcontractor/jobs/${ids.done}`, 'subcontractor/earnings', 'subcontractor/calendar', 'subcontractor/onboarding', 'subcontractor/guide', 'subcontractor/site'] },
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
const waitFor = async (url) => { for (let i = 0; i < 120; i++) { if (await fetch(url).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 500)); } console.error(`no answer from ${url}`); process.exit(2); };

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
  procs.push(spawn('bash', ['scripts/serve-local.sh', String(PORT)], { cwd: ROOT, env, stdio: 'ignore' }));
  await waitFor(`http://127.0.0.1:${PORT}/api/health`);
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };
  files = createServer((req, res) => { // the exported app; an unknown path is the app itself, as a phone opens a link
    const p = path.join(WEB, decodeURIComponent(new URL(req.url, 'http://x').pathname)); const f = p.startsWith(WEB) && existsSync(p) && statSync(p).isFile() ? p : path.join(WEB, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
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
/** A phone with this person's sign-ins kept on it; `net.off` takes its signal away. */
async function phone(p, width, height) {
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
  tab.on('pageerror', (e) => errs.push(`script error: ${e.message.slice(0, 300)}`));
  tab.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errs.push(`console: ${m.text().slice(0, 300)}`); });
  // a covered screen stays in the page behind the open one: only what is really on top counts
  await tab.addInitScript(() => { window.onTop = (e) => { const b = e.getBoundingClientRect(); if (!b.width || !b.height || b.bottom <= 0 || b.top >= innerHeight) return false; const at = document.elementFromPoint(Math.min(Math.max(b.left + b.width / 2, 1), innerWidth - 1), Math.min(Math.max(b.top + b.height / 2, 1), innerHeight - 1)); return Boolean(at && (e.contains(at) || at.contains(e))); }; });
  return { ctx, tab, errs, net };
}
async function walk(who, p, width, height) {
  const { ctx, tab, errs } = await phone(p, width, height);
  const look = async (name) => {
    await tab.waitForFunction(() => ![...document.querySelectorAll('[aria-label="Loading"]')].some((e) => window.onTop(e)), null, { timeout: 15000 }).catch(() => errs.push('still loading after 15 s'));
    await tab.waitForTimeout(150);
    const f = await tab.evaluate(() => {
      const on = window.onTop;
      const leaves = [...document.querySelectorAll('#root *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && on(e));
      const small = [...document.querySelectorAll('[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],a,input,textarea')].filter(on)
        .filter((e) => { const b = e.getBoundingClientRect(); return (b.height < 43.5 || b.width < 43.5) && !(e.getAttribute('role') === 'link' && getComputedStyle(e).display === 'inline') && e.type !== 'checkbox' && !/, back$|^Go back$/.test(e.getAttribute('aria-label') ?? ''); }) // the web back arrow is not the phone's
        .map((e) => { const b = e.getBoundingClientRect(); return `${(e.getAttribute('aria-label') ?? e.innerText ?? '').slice(0, 30)} ${Math.round(b.width)}x${Math.round(b.height)}`; });
      const wide = [...document.querySelectorAll('#root *')].filter((e) => e.children.length === 0 && e.getBoundingClientRect().right > innerWidth + 1 && on(e)).map((e) => (e.textContent || e.tagName).slice(0, 40));
      return { text: leaves.map((e) => e.innerText).join(' '), small, wide };
    });
    const found = errs.splice(0);
    const flat = f.text.replace(/\s+/g, ' ');
    if (flat.trim().length < 40) found.push(`empty screen: "${flat.trim()}"`);
    const w = words.exec(flat); if (w) found.push(`says "${flat.slice(Math.max(0, w.index - 40), w.index + 80)}"`);
    if (f.small.length) found.push(`under 44 px: ${[...new Set(f.small)].slice(0, 5).join(' | ')}`);
    if (f.wide.length) found.push(`past the right edge: ${[...new Set(f.wide)].slice(0, 3).join(' | ')}`);
    const file = `${who}-${width}-${name.replace(/([0-9a-f]{4})[0-9a-f]{4}-[0-9a-f-]{27}/g, '$1').replace(/[^a-z0-9]+/gi, '_') || 'home'}.jpg`;
    await tab.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 70 });
    seen++; report.push({ who, width, name, file, found });
    if (found.length) console.log(`PROBLEM ${who} ${width} ${name}\n   ${found.join('\n   ')}`);
  };
  calm();
  if (p.home) {
    const home = async () => { await tab.goto(`http://127.0.0.1:${STATIC}/`); await tab.waitForSelector('[role=tab]', { timeout: 20000 }).catch(() => {}); };
    await home();
    const tabs = await tab.locator('[role=tablist] [role=tab]').count();
    if (tabs < 3) errs.push(`only ${tabs} tabs`);
    for (let i = 0; i < tabs; i++) { const t = tab.locator('[role=tablist]').last().locator('[role=tab]').nth(i); const label = ((await t.getAttribute('aria-label', { timeout: 2000 }).catch(() => null)) ?? String(i)).replace(', open', ''); await t.click({ timeout: 5000 }).catch(() => errs.push(`the ${label} tab could not be pressed`)); await look(`tab ${i} ${label}`); }
    await tab.getByRole('button', { name: 'Settings', exact: true }).first().click(); await look('settings');
  }
  for (const u of p.paths) { if (!u) continue; calm(); await tab.goto(`http://127.0.0.1:${STATIC}/${u}`); await tab.waitForFunction(() => [...document.querySelectorAll('[role=button],[role=heading],[role=link],[aria-label="Loading"]')].some((e) => window.onTop(e)), null, { timeout: 20000 }).catch(() => {}); await look(`page ${u}`); }
  await ctx.close();
}
const jobs = Object.entries(all).filter(([who]) => !only.length || only.includes(who)).flatMap(([who, p]) => sizes.map(([w, h]) => [who, p, w, h]));
await Promise.all([0, 1, 2].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await walk(...j); })); // three at a time

// ---------------------------------------------------------------- the main jobs, done by hand on the same database
const press = (t, name) => t.getByRole('button', { name, exact: true }).locator('visible=true').first().click({ timeout: 8000 });
const says = (t, words) => t.getByText(words).locator('visible=true').first().waitFor({ timeout: 10000 });
const FLOWS = {
  'a client asks for a quote once, and it shows on Home': ['client', async (t) => {
    await t.getByRole('tab', { name: 'Quote' }).click(); await t.getByRole('button', { name: /^Service type/ }).click(); await press(t, 'Window Cleaning');
    await press(t, 'Submit request'); await says(t, /We got your request/); await press(t, 'Submit request'); await says(t, /Please fill in service type/);
    await t.getByRole('tab', { name: 'Home' }).click(); await says(t, /we are preparing your quote/);
  }],
  'no signal: a page says so, and Try again brings it back': ['client', async (t, net) => {
    net.off = true; await t.getByRole('tab', { name: 'History' }).click(); await says(t, /offline|signal|connection/i); net.off = false; await press(t, 'Try again'); await says(t, 'Past jobs');
  }],
  'a crew takes an offer and says it is on the way': ['crew', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/jobs/${ids.offer}`); await press(t, 'Accept the job'); await says(t, 'Where and when');
    await t.goto(`http://127.0.0.1:${STATIC}/subcontractor/jobs/${ids.today}`); await press(t, 'On my way'); await says(t, 'En route');
  }],
  'staff finish a To do, and the list gets shorter': ['sales', async (t) => {
    await t.getByRole('tab', { name: 'To do' }).click(); await says(t, /^\d+ open$/); const count = async () => parseInt(await t.getByText(/^\d+ open$/).locator('visible=true').first().innerText(), 10);
    const was = await count(); await press(t, 'Done'); await t.waitForTimeout(1500); if (await count() !== was - 1) throw new Error(`still ${await count()} of ${was} open`);
  }],
  'an Admin changes a saved setting: Save comes with the change and goes after it': ['admin', async (t) => {
    await t.goto(`http://127.0.0.1:${STATIC}/admin/settings`); const rule = t.getByRole('button', { name: /^A refund waits for approval/ }).locator('visible=true').first(); await rule.waitFor();
    if (await t.getByRole('button', { name: 'Save', exact: true }).count()) throw new Error('Save shows before a change');
    await rule.click(); await press(t, 'Daily email'); await press(t, 'Save'); await t.getByRole('button', { name: 'Save', exact: true }).waitFor({ state: 'detached', timeout: 10000 });
  }]
};
let failed = 0;
for (const [name, [who, run]] of Object.entries(FLOWS)) {
  if (only.length && !only.includes(who)) continue;
  calm(); const { ctx, tab, net, errs } = await phone(all[who], 390, 844);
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
