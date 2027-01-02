#!/usr/bin/env node
// Draws the store screenshots listed in store/screenshots.json from the app's own screens in a browser, with made-up people.
// Start the walk's local stack first and leave it up, then run this:
//   scripts/walk.mjs --keep --only none        (in one terminal)
//   scripts/store-shots.mjs [--only duo]       (in another; writes the plain captures to /tmp/cg-captures/<device>/NN.png)
// then, from the repo root:  node node_modules/@almash/kit/bin/native-store-frame.mjs /tmp/cg-captures
// The status bar is drawn here. Compare with a build on a real phone before a release.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.resolve(APP, '../../package.json'))('@playwright/test');
const PORT = Number(process.env.PORT ?? 3103); const STATIC = `http://127.0.0.1:${PORT + 300}`;
const OUT = process.env.OUT ?? '/tmp/cg-walk';
const CAPTURES = process.env.CAPTURES ?? '/tmp/cg-captures';
const ids = JSON.parse(readFileSync(path.join(OUT, 'ids.json'), 'utf8'));
const list = JSON.parse(readFileSync(path.join(APP, 'store/screenshots.json'), 'utf8'));
const only = process.argv[process.argv.indexOf('--only') + 1];

/** Pixels per point, then what the phone keeps for itself: top, right, bottom, left. The size in pixels is in screenshots.json. */
const DEVICES = {
  'iphone-6.9': [3, [62, 0, 34, 0]], 'ipad-13': [2, [24, 0, 20, 0]], 'iphone-duo-outer': [3, [0, 84, 34, 0]],
  'iphone-duo-inner': [3, [0, 84, 34, 0]], 'android-phone': [3, [32, 0, 16, 0]], 'android-tablet': [2, [28, 0, 16, 0]]
};
// the walk's people carry test words; the pictures show made-up names that read like a home
const NAMES = [['Nia Test', 'Nia Moore'], ['Omar Test', 'Omar Reyes'], ['Test Lane', 'Maple Lane'], ['Alpha Exterior', 'Northside Exterior']];
const API = 'https://cleanguys.ca/api/m/v1';
// today's job gets a before photo from the site's own pictures, and its note a few words, so the screen is not half empty
const BEFORE = readFileSync(path.resolve(APP, '../../public/images/gutter-cleaning.webp')).toString('base64');
// the walk's photos are flat colour blocks and its job has a windy day: neither belongs in a store picture
const tidy = (k, v) => (k === 'photos' && Array.isArray(v) ? [] : k === 'weather' ? null : k === 'job' && v?.job_number ? { ...v, photos: [{ id: 'store', kind: 'before', key: 'store-before' }] } : v);

const press = (t, name) => t.getByRole('button', { name, exact: true }).locator('visible=true').first().click({ timeout: 8000 });
const tab = (t, name) => t.getByRole('tab', { name }).locator('visible=true').first().click({ timeout: 8000 });
/** How each screen of screenshots.json is reached: who is signed in, and what they open. */
const OPEN = {
  ClientHome: ['client', async () => {}],
  ClientQuoteForm: ['client', async (t) => { await tab(t, 'Quote'); await press(t, 'Window Cleaning'); await press(t, 'Gutter Cleaning'); }],
  ClientJob: ['client', async (t) => { await t.goto(`${STATIC}/account/jobs/${ids.today}`); }],
  ClientInvoice: ['client', async (t) => { await t.goto(`${STATIC}/invoice/${ids.invoice_token}`); }],
  CrewHome: ['crew', async () => {}],
  CrewJob: ['crew', async (t) => { await tab(t, 'Jobs'); await t.getByRole('button', { name: /Gutter Cleaning/i }).locator('visible=true').first().click({ timeout: 8000 }); await t.getByText('Clock and notes').locator('visible=true').first().evaluate((e) => e.scrollIntoView({ block: 'start' })); await t.getByRole('textbox', { name: /Note for Dispatch/i }).locator('visible=true').first().fill('Side gate is open. Starting at the back.'); }]
};

/** The clock and battery a phone draws itself. */
function statusBar({ top, right, android, width }) {
  const d = document.createElement('div'); const ink = matchMedia('(prefers-color-scheme: dark)').matches ? '#fff' : '#111';
  const battery = `<svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3" fill="none" stroke="${ink}" opacity=".4"/><rect x="2" y="2" width="18" height="8" rx="1.5" fill="${ink}"/><rect x="23" y="4" width="2" height="4" rx="1" fill="${ink}" opacity=".4"/></svg>`;
  const signal = `<svg width="17" height="12" viewBox="0 0 17 12" fill="${ink}"><rect y="8" width="3" height="4" rx=".5"/><rect x="4.5" y="5.5" width="3" height="6.5" rx=".5"/><rect x="9" y="3" width="3" height="9" rx=".5"/><rect x="13.5" width="3" height="12" rx=".5"/></svg>`;
  const clock = `<b style="font:600 ${android ? 13 : 16}px -apple-system,Inter,Roboto,Arial,sans-serif;color:${ink}">9:41</b>`;
  const side = right && !top; // an iPhone Duo keeps them in the strip at its side
  d.style.cssText = `position:fixed;z-index:99999;pointer-events:none;display:flex;align-items:center;` + (side
    ? `right:0;top:40px;width:${right}px;flex-direction:column;gap:8px`
    : `left:0;top:0;width:${width}px;height:${top}px;box-sizing:border-box;justify-content:space-between;padding:0 ${Math.max(top > 50 ? 44 : 16, Math.round(width * 0.055))}px`);
  d.innerHTML = `${clock}<span style="display:flex;gap:6px;align-items:center">${signal}${battery}</span>`;
  document.body.appendChild(d);
}

const browser = await chromium.launch().catch(() => chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' }).catch(() => chromium.launch({ channel: 'chrome' })));
for (const [device, [width_, height_]] of Object.entries(list.devices)) {
  if (process.argv.includes('--only') && !device.includes(only)) continue;
  const [scale, [top, right, bottom, left]] = DEVICES[device];
  const dir = path.join(CAPTURES, device); mkdirSync(dir, { recursive: true });
  for (const [i, shot] of list.shots.entries()) {
    const [who, go] = OPEN[shot.screen];
    const { store } = await (await fetch(`${STATIC}/__p?who=${who}`)).json();
    const ctx = await browser.newContext({ viewport: { width: width_ / scale, height: height_ / scale }, deviceScaleFactor: scale, hasTouch: true, isMobile: true, colorScheme: 'light', reducedMotion: 'reduce', bypassCSP: true, timezoneId: 'America/Toronto', locale: 'en-CA' });
    await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, store);
    await ctx.route(`${API}/**`, async (route) => {
      const q = route.request(); const h = { ...q.headers() }; delete h.origin; delete h.referer;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (q.url().includes('/crew/file?key=store-before')) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ ok: true, data: { content_type: 'image/webp', data: BEFORE } }) });
      const r = await fetch(q.url().replace(API, `http://127.0.0.1:${PORT}/api/m/v1`), { method: q.method(), headers: h, body: q.method() === 'GET' ? undefined : q.postData() });
      const type = r.headers.get('content-type') ?? 'application/json';
      let body = Buffer.from(await r.arrayBuffer());
      if (type.includes('json')) body = JSON.stringify(JSON.parse(NAMES.reduce((s, [a, b]) => s.replaceAll(a, b), body.toString()), tidy));
      await route.fulfill({ status: r.status, headers: { 'content-type': type, ...cors }, body }).catch(() => {});
    });
    const t = await ctx.newPage(); const errs = []; t.on('pageerror', (e) => errs.push(e.message));
    const cdp = await ctx.newCDPSession(t); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
    await t.goto(`${STATIC}/`); await t.getByRole('tab').first().waitFor();
    await go(t); await t.waitForLoadState('networkidle'); await t.waitForTimeout(1500);
    await t.evaluate(statusBar, { top, right, android: device.startsWith('android'), width: width_ / scale });
    const file = path.join(dir, `${String(i + 1).padStart(2, '0')}.png`);
    await t.screenshot({ path: file });
    console.log(file, errs.join('; '));
    await ctx.close();
  }
}
await browser.close();
