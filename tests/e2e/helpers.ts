import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const HUB = process.env.FAKE_HUB_URL ?? 'http://127.0.0.1:3193';
const DB = process.env.E2E_DATABASE_URL ?? `postgresql://postgres@127.0.0.1:${process.env.CLEANGUYS_LOCAL_PORT ?? '54403'}/${process.env.CLEANGUYS_LOCAL_DB ?? 'cleanguys'}`;

/** One value from the test database (checks what the page cannot show, such as the outbox). */
export const sql = (query: string): string => execFileSync('psql', ['-X', '-At', DB, '-c', query], { encoding: 'utf8' }).trim();

/** The set prices as they are now. Give back what comes out: a test that changes them leaves them as it found them. */
export const keepRates = (): (() => void) => {
  const was = sql("select coalesce(jsonb_agg(to_jsonb(r)), '[]') from app.quote_rate r");
  return () => { sql(`delete from app.quote_rate; insert into app.quote_rate select * from jsonb_populate_recordset(null::app.quote_rate, $r$${was}$r$)`); };
};

/** The What's new pop-up opens over the desk until it was read to its end: scroll it and close it when it shows, as a person does. */
export const closeNews = (page: Page) => page.addLocatorHandler(page.getByTestId('whats-new'), async () => {
  // a redirect can take the pop-up away while it is being closed, and a scroll before the page is ready is not heard: look again each time
  await expect(async () => {
    if (!(await page.getByTestId('whats-new').isVisible())) return;
    await page.getByTestId('whats-new-body').evaluate((e) => { e.scrollTop = 0; e.scrollTop = e.scrollHeight; }, undefined, { timeout: 500 });
    await page.getByTestId('whats-new-dismiss').click({ timeout: 500 });
  }).toPass({ intervals: [100] });
});

/** Sign in as a staff role through the fake hub, the same redirects as the real hub. */
export async function signInAs(page: Page, role: 'admin' | 'sales' | 'dispatch' | 'finance', next = '/staff') {
  const r = await fetch(`${HUB}/__staff`, { method: 'POST', body: JSON.stringify({ role }) });
  expect(r.ok).toBe(true);
  await closeNews(page);
  await page.goto(`/sso/start?next=${encodeURIComponent(next)}`);
  await page.waitForURL((u) => u.pathname === next.split('?')[0]);
}

const SIGN_IN = process.env.FAKE_SUPABASE_URL ?? `http://127.0.0.1:${process.env.FAKE_SUPABASE_PORT ?? '3194'}`;
/** Sign in as a client or an older crew company with this confirmed email (tests/tools/fake-supabase.mjs). */
export async function signInClient(page: Page, email: string) {
  const r = await fetch(`${SIGN_IN}/__user`, { method: 'POST', body: JSON.stringify({ email }) });
  expect(r.ok).toBe(true);
  const { cookie } = (await r.json()) as { cookie: { name: string; value: string } };
  const base = test.info().project.use.baseURL ?? 'http://localhost:3103';
  await page.context().addCookies([{ ...cookie, url: base }]);
}
/** The page of the last sign-in link emailed to an address (from the outbox), as a path of this site. */
export const lastSignInLink = (email: string): string => { const u = new URL(sql(`select vars ->> 'link' from app.notification_outbox where template = 'account_sign_in_link' and to_address = '${email}' order by created_at desc limit 1`)); return u.pathname + u.search + u.hash; };

/** No serious or critical accessibility problem, and no sideways scroll. */
export async function expectAccessible(page: Page, where: string) {
  // the pointer is moved off the page first: a link caught mid hover-fade is not what a reader sees
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).disableRules(['document-title']).analyze();
  // axe's title rule, with a wait: an in-app move takes the title out and puts it back some milliseconds later. No title still fails
  await expect(page, `title on ${where}`).toHaveTitle(/\S/);
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
  expect(bad, `accessibility on ${where}`).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where}`).toBeLessThanOrEqual(1);
  expect(await splitWords(page), `words or amounts broken over two lines on ${where}`).toEqual([]);
}
/** A short word or an amount that breaks in the middle: its box is too narrow (a menu one letter wide, "$13.0" over "0"). */
export const splitWords = (page: Page) => page.evaluate(() => {
  const bad: string[] = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const r = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || !el.checkVisibility() || el.closest('svg, script, style, [aria-hidden="true"]')) continue;
    // words kept for screen readers only stand in a box of one pixel
    let hidden = false; for (let p: HTMLElement | null = el; p && !hidden; p = p.parentElement) hidden = p.offsetWidth <= 1 && getComputedStyle(p).position === 'absolute';
    if (hidden) continue;
    for (const m of (n.textContent ?? '').matchAll(/(?<![^\s])[$\p{L}\d.,%]{2,16}(?![^\s])/gu)) {
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
      if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 4) bad.push(`"${m[0]}" in ${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`);
    }
  }
  return bad.slice(0, 5);
});
export const unique = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/** No sideways scroll on the page (ported from CarmaCars Release 46). */
export async function noOverflow(page: Page, where = page.url()) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `sideways scroll on ${where}`).toBeLessThanOrEqual(1);
}

/** A panel (dialog, drawer, popover) lies inside the window and nothing inside it runs past either side (CarmaCars r46). */
export async function panelFits(page: Page, panel: Locator) {
  await expect(panel).toBeVisible();
  const { box, wide } = await panel.evaluate((root) => {
    const w = window.innerWidth;
    const r = root.getBoundingClientRect();
    const name = (e: Element) => `${e.tagName.toLowerCase()} ${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)} "${(e.textContent ?? '').trim().slice(0, 30)}"`;
    const wide = [...root.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > w + 0.5 || b.left < -0.5) && !e.closest('[aria-hidden="true"]'); })
      .filter((e, _i, all) => !all.some((o) => o !== e && e.contains(o))).slice(0, 5).map(name);
    return { box: r.left >= -0.5 && r.right <= w + 0.5 ? null : `the panel ${Math.round(r.left)}..${Math.round(r.right)} in ${w}`, wide };
  });
  expect(box, 'the panel inside the window').toBeNull();
  expect(wide, 'nothing inside the panel past the edge').toEqual([]);
}

/** Each label of the bar at the foot of a phone stays inside its own button: it wraps instead of running over its neighbours. */
export async function labelsInButtons(page: Page, selector = '.portal-foot a, .portal-foot button') {
  const out = await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((b) => (b as HTMLElement).offsetParent).map((b) => {
    const range = document.createRange(); range.selectNodeContents(b.querySelector('.sr-only') ? [...b.childNodes].find((n) => n.nodeType === 3) ?? b : b);
    const lr = range.getBoundingClientRect(); const br = b.getBoundingClientRect();
    if (lr.width <= 1) return null;
    return lr.left < br.left - 0.5 || lr.right > br.right + 0.5 || br.right > window.innerWidth + 0.5 ? `"${b.textContent}" ${Math.round(lr.left)}..${Math.round(lr.right)} in ${Math.round(br.left)}..${Math.round(br.right)}` : null;
  }).filter(Boolean), selector);
  expect(out, 'labels past their button').toEqual([]);
}
