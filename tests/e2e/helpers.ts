import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const HUB = process.env.FAKE_HUB_URL ?? 'http://127.0.0.1:3193';
const DB = process.env.E2E_DATABASE_URL ?? `postgresql://postgres@127.0.0.1:${process.env.CLEANGUYS_LOCAL_PORT ?? '54403'}/${process.env.CLEANGUYS_LOCAL_DB ?? 'cleanguys'}`;

/** One value from the test database (checks what the page cannot show, such as the outbox). */
export const sql = (query: string): string => execFileSync('psql', ['-X', '-At', DB, '-c', query], { encoding: 'utf8' }).trim();

/** Sign in as a staff role through the fake hub, the same redirects as the real hub. */
export async function signInAs(page: Page, role: 'admin' | 'sales' | 'dispatch' | 'finance', next = '/staff') {
  const r = await fetch(`${HUB}/__staff`, { method: 'POST', body: JSON.stringify({ role }) });
  expect(r.ok).toBe(true);
  await page.goto(`/sso/start?next=${encodeURIComponent(next)}`);
  await page.waitForURL((u) => u.pathname === next.split('?')[0]);
}

/** No serious or critical accessibility problem, and no sideways scroll. */
export async function expectAccessible(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
  expect(bad, `accessibility on ${where}`).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${where}`).toBeLessThanOrEqual(1);
}
export const unique = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
