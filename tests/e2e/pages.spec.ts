import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { expectAccessible, labelsInButtons, signInAs, sql, unique } from './helpers';

const PUBLIC = ['/', '/services', '/services/gutter-cleaning', '/locations/toronto', '/services/gutter-cleaning/oakville', '/get/window-cleaning/in/canada-ontario-the-annex', '/get/window-cleaning/condo/for/move-out', '/in/canada-ontario-toronto', '/versus/gutter-cleaning/window-cleaning', '/get/window-cleaning/in/canada-ontario-thunder-bay', '/commercial', '/about', '/quote', '/contact', '/faq', '/how-it-works', '/cancellation-policy', '/guide', '/blog', '/careers', '/privacy', '/terms', '/sign-in', '/become-a-subcontractor', '/subcontractor/sign-in'];

test('every public page: one h1, readable at this width, no accessibility problem, security headers', async ({ page }) => {
  test.setTimeout(180_000);
  for (const path of PUBLIC) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    expect(res?.headers()['x-almash-schema'], path).toMatch(/^\d{4}$/);
    expect(res?.headers()['content-security-policy'], path).toContain("script-src 'self' 'nonce-");
    await expect(page.locator('h1'), path).toHaveCount(1);
    await expectAccessible(page, path);
  }
});

test('place pages: every page is offered to search, a synonym redirects in one hop, an unknown place is 404', async ({ page, request }) => {
  await page.goto('/services/gutter-cleaning/oakville');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gutter Cleaning in Oakville');
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.getByText('Also searched as: Eavestrough cleaning')).toBeVisible();
  // the board folds long text under "Read more"; it is in the page either way, so count the page text, not only what is open
  const words = ((await page.locator('main section').nth(1).textContent()) ?? '').split(/\s+/).length;
  expect(words).toBeGreaterThanOrEqual(250);
  const syn = await request.get('/services/eavestrough-cleaning/oakville', { maxRedirects: 0 });
  expect(syn.status()).toBe(308);
  expect(syn.headers().location).toBe('/services/gutter-cleaning/oakville');
  expect((await request.get('/services/gutter-cleaning/atlantis')).status()).toBe(404);
  expect((await request.get('/services/boat-storage/oakville')).status()).toBe(404);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/services/gutter-cleaning/oakville<');
  expect(sitemap).toContain('/services/gutter-cleaning<');
});

test('careers shows only this business\'s roles and Apply opens the central application', async ({ page }) => {
  await page.goto('/careers');
  await expect(page.getByRole('heading', { name: 'Crew Member' })).toBeVisible();
  await expect(page.getByText('Other Role')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Apply for Crew Member' })).toHaveAttribute('href', 'https://almash.ca/careers/crew-member/apply');
});

test('the cookie notice: essential only by default, the choice is kept', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByRole('region', { name: 'Cookie notice' });
  await expect(bar.getByRole('button', { name: 'OK' })).toBeVisible();
  expect((await bar.boundingBox())!.width).toBeLessThanOrEqual(34 * 16 + 1);
  await page.getByRole('button', { name: 'Needed only' }).click();
  await expect(page.getByRole('region', { name: 'Cookie notice' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Cookie notice' })).toHaveCount(0);
});

test('staff portal as every role: each page opens or is refused by role, with no accessibility problem', async ({ page }) => {
  // 80 page loads with an accessibility scan each: on the shared 2-CPU build machine under load this passes 3 minutes
  test.setTimeout(480_000);
  const desks: Record<string, string[]> = { '/staff/unanswered': ['admin', 'sales', 'dispatch'], '/staff/inbox': ['admin', 'sales', 'dispatch', 'finance'], '/staff/search': ['admin', 'sales', 'dispatch', 'finance'], '/staff/kpis': ['admin', 'sales', 'finance'], '/staff/incidents': ['admin', 'dispatch'], '/staff/check-ins': ['admin', 'dispatch'], '/staff/reviews': ['admin', 'sales', 'dispatch'] };
  const pages = { all: ['/staff', '/staff/live', '/staff/todos', '/staff/alerts', '/staff/guide', '/staff/academy', '/staff/jobs', '/staff/schedule', '/staff/tips', '/staff/subcontractors', '/staff/agents'], sales: ['/staff/leads', '/staff/visitors', '/staff/games', '/staff/quotes'], finance: ['/staff/payments', '/staff/approvals', '/staff/payouts', '/staff/accounting'], admin: ['/admin/settings', '/admin/logs', '/admin/audit', '/admin/academy', '/admin/deck', '/staff/promos', '/admin/sites', '/admin/agreements', '/admin/agents'] };
  for (const role of ['admin', 'sales', 'dispatch', 'finance'] as const) {
    await page.context().clearCookies();
    await signInAs(page, role);
    for (const path of pages.all) { expect((await page.goto(path))?.status(), `${role} ${path}`).toBe(200); await expect(page.locator('h1')).toHaveCount(1); await expectAccessible(page, `${role} ${path}`); }
    for (const path of pages.sales) {
      await page.goto(path);
      if (role === 'admin' || role === 'sales') { await expect(page.getByText('Your role does not include this.')).toHaveCount(0); await expectAccessible(page, `${role} ${path}`); }
      else await expect(page.getByText('Your role does not include this.')).toBeVisible();
    }
    for (const path of pages.finance) {
      await page.goto(path);
      if (role === 'admin' || role === 'finance') { await expect(page.getByText('Your role does not include this.')).toHaveCount(0); await expectAccessible(page, `${role} ${path}`); }
      else await expect(page.getByText('Your role does not include this.')).toBeVisible();
    }
    for (const [path, roles] of Object.entries(desks)) {
      await page.goto(path);
      if (roles.includes(role)) { await expect(page.getByText('Your role does not include this.'), `${role} ${path}`).toHaveCount(0); await expect(page.locator('h1')).toHaveCount(1); await expectAccessible(page, `${role} ${path}`); }
      else await expect(page.getByText('Your role does not include this.'), `${role} ${path}`).toBeVisible();
    }
    for (const path of pages.admin) {
      await page.goto(path);
      if (role === 'admin') { expect(new URL(page.url()).pathname).toBe(path); await expectAccessible(page, `${role} ${path}`); }
      else expect(new URL(page.url()).pathname).toBe('/staff/no-access');
    }
  }
});

test('signed out: portals send you to sign-in, the old admin cookie opens nothing', async ({ page, context, request }) => {
  await context.addCookies([{ name: 'admin_auth', value: '1', url: 'http://localhost:3103' }]);
  await page.goto('/admin');
  expect(new URL(page.url()).pathname).toBe('/sign-in');
  await page.goto('/staff/leads');
  expect(new URL(page.url()).pathname).toBe('/sign-in');
  expect((await request.get('/api/admin/jobs', { headers: { cookie: 'admin_auth=1' } })).status()).toBe(404);
  expect((await request.get('/internal/v1/health')).status()).toBe(401);
  expect((await request.get('/internal/v1/health', { headers: { 'cf-ray': 'x' } })).status()).toBe(404);
  expect((await request.post('/api/jobs/tick')).status()).toBe(404);
});

test('Done on a Today row closes that To do and stays on the page', async ({ page }) => {
  const title = unique('Call back about a window quote');
  sql(`insert into app.todo (title, priority, due_at, url) values ('${title}', 1, now() - interval '30 days', '/staff/leads/00000000-0000-4000-8000-000000000001')`);
  await signInAs(page, 'admin');
  const row = page.getByRole('listitem').filter({ hasText: title });
  // the row's link opens the record; it is a full finger's height, and it leaves the button beside it free to press
  expect((await row.getByRole('link', { name: title }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await row.getByRole('button', { name: 'Done' }).click();
  await expect(row).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/staff');
});

test('sign out revokes the session', async ({ page }) => {
  await signInAs(page, 'sales');
  const cookies = await page.context().cookies();
  // a phone has the whole menu, and the way out, behind Menu
  if (page.viewportSize()!.width < 1024) {
    await labelsInButtons(page);
    await page.getByRole('button', { name: /^Menu/ }).click();
    await expect(page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Quotes' })).toBeVisible();
    await expectAccessible(page, 'the portal menu');
  }
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/sign-in');
  // the old cookie, put back, is dead
  await page.context().addCookies(cookies);
  await page.goto('/staff');
  expect(new URL(page.url()).pathname).toBe('/sign-in');
});

test('grid pages: served place has a quote form, a place outside the area says coming soon, a bad address is 404, sitemaps are an index of files', async ({ page, request }) => {
  test.setTimeout(150_000);
  const twin = await request.get('/get/window-washing/in/canada-ontario-toronto', { maxRedirects: 0 });
  expect(twin.status()).toBe(308); expect(twin.headers().location).toMatch(/\/services\/window-cleaning\/toronto$/);
  await page.goto('/get/window-cleaning/in/canada-ontario-port-credit');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Window Cleaning in Port Credit');
  await expect(page.locator('#quote')).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.getByText('Statistics Canada').first()).toBeVisible();
  await page.goto('/get/window-cleaning/in/canada-ontario-thunder-bay');
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  await expect(page.getByText(/coming soon/i).first()).toBeVisible();
  await expect(page.locator('#quote')).toHaveCount(0);
  for (const p of ['/get/window-cleaning', '/get/window-cleaning/in/atlantis', '/get/boat-storage/in/canada', '/get/window-cleaning/for/pirates', '/versus/window-cleaning/gutter-cleaning', '/in/atlantis']) expect((await request.get(p)).status(), p).toBe(404);
  const idx = await (await request.get('/sitemap-grid.xml')).text();
  expect(idx).toContain('<sitemapindex'); expect(idx).toContain('/sitemaps/core-1.xml');
  const syn = await request.get('/get/power-washing/house/in/canada-ontario-toronto', { maxRedirects: 0 });
  expect(syn.status()).toBe(308); expect(syn.headers().location).toMatch(/\/get\/pressure-washing\/house\/in\/canada-ontario-toronto$/);
  // random pages of every kind of sitemap file: each answers 200, says index and names itself (almash REQ-134)
  const drawn = await promisify(execFile)('node', ['node_modules/@almash/kit/bin/sitemap-check.mjs', new URL(page.url()).origin, '--per-kind=4'], { timeout: 120_000 }).catch((e: { stdout?: string; stderr?: string }) => ({ stdout: `FAILED ${e.stdout ?? ''}${e.stderr ?? ''}` }));
  expect(drawn.stdout).not.toContain('FAILED');
  expect(await (await request.get('/robots.txt')).text()).toMatch(/Sitemap: .*\/sitemap-grid\.xml/);
});
