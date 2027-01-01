import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql } from './helpers';

// 0173 (REQ-112): the tools above a staff list, the sort kept for the person, and one search for each list.
// The name to find is a word: a number also stands in the time of every row at some minute of the hour.
test.beforeAll(() => {
  sql(`insert into app.lead (id, form, name, email, status, service_slug, created_at) select md5('list-lead' || n)::uuid, case when n % 3 = 0 then 'contact' else 'quote' end, 'Listed Person ' || lpad(n::text, 2, '0') || case when n = 1 then ' Quill' else '' end, 'list' || n || '@example.test', 'lost', case when n % 2 = 0 then 'window-cleaning' else 'junk-removal' end, now() - n * interval '1 day' from generate_series(1, 70) n on conflict do nothing`);
});

test('a staff list is found, filtered and sorted, and the sort is there on the next visit', async ({ page }) => {
  await signInAs(page, 'sales');
  await page.goto('/staff/leads?status=lost');
  const list = page.locator('[data-list="leads"]'), rows = list.locator('tbody tr:visible');
  await expect(rows).toHaveCount(50);
  await expect(list.getByTestId('list-sort')).toHaveValue('newest');
  await expectAccessible(page, 'leads with the list tools');
  await list.getByTestId('list-find').fill('person quill');
  await expect(rows).toHaveCount(1);
  await list.getByTestId('list-clear').click();
  await list.getByTestId('list-more').click();
  expect(await rows.count()).toBeGreaterThanOrEqual(70);
  await list.getByTestId('list-filter').first().selectOption({ index: 1 });
  await expect(list.getByTestId('list-count')).toContainText(' of ');
  await page.reload();
  await expect(list.getByTestId('list-count')).toContainText(' of ');
  await list.getByTestId('list-clear').click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/list-sort'));
  await list.getByTestId('list-sort').selectOption('oldest');
  expect((await saved).status()).toBe(204);
  await expect(rows.first()).toContainText('Listed Person 70');
  await page.reload();
  await expect(list.getByTestId('list-sort')).toHaveValue('oldest');
  await expect(rows.first()).toContainText('Listed Person 70');
  await list.getByTestId('list-sort').selectOption('newest');
  // newest first among these 70: another file may have left a lost lead of today above them
  await expect(rows.filter({ hasText: 'Listed Person' }).first()).toContainText('Listed Person 01');
});

test('words typed before the page is ready still filter the list (a slow phone)', async ({ page }) => {
  await signInAs(page, 'sales');
  await page.route(/\/_next\/static\/.*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 1000)); await r.continue(); });
  await page.goto('/staff/leads?status=lost', { waitUntil: 'commit' });
  const list = page.locator('[data-list="leads"]');
  await list.getByTestId('list-find').fill('person quill');
  await expect(list.locator('tbody tr:visible')).toHaveCount(1);
});

test('a page with its own search has that one only', async ({ page }) => {
  sql(`insert into public.cleanguys_customers (email, name) select 'listcust' || n || '@example.test', 'Listed Client ' || n from generate_series(1, 9) n on conflict do nothing`);
  await signInAs(page, 'admin');
  await page.goto('/admin/customers');
  await expect(page.locator('[data-list="desk-customers"]').getByTestId('list-sort')).toBeVisible();
  await expect(page.getByTestId('list-find')).toHaveCount(0);
  await expect(page.getByRole('main').locator('input[type=search]')).toHaveCount(1);
});

test('nobody signed in keeps no sort', async ({ request }) => {
  expect((await request.post('/api/list-sort', { headers: { 'content-type': 'application/json' }, data: { list: 'leads', sort: 'az' } })).status()).toBe(401);
});
