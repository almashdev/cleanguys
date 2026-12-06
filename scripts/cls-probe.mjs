// Names the elements behind a layout shift on one page (used when Lighthouse fails): node scripts/cls-probe.mjs URL
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://127.0.0.1:3103/';
const b = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME_PATH || undefined });
const p = await (await b.newContext({ viewport: { width: 1350, height: 940 } })).newPage();
await p.addInitScript(() => {
  window.__ls = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__ls.push({ v: +e.value.toFixed(4), t: Math.round(e.startTime), s: e.sources.map((s) => { const n = s.node; return n ? `${n.nodeName}.${String(n.className || '').slice(0, 70)} "${(n.textContent || '').trim().slice(0, 30)}" ${JSON.stringify(s.previousRect)}->${JSON.stringify(s.currentRect)}` : 'gone'; }) }); }).observe({ type: 'layout-shift', buffered: true });
});
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(5000);
console.log('layout shifts on', url, JSON.stringify(await p.evaluate(() => window.__ls), null, 1));
await b.close();
