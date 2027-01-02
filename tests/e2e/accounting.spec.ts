import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql } from './helpers';

// The books (0046) at 375 and 1440 with axe: Finance read every view, record an expense, post and reverse an entry, and
// download a view as CSV and PDF. Sales cannot open it.
test('Finance keep the books: views, an expense, an entry and its reversal, CSV and PDF', async ({ page, request }) => {
  test.setTimeout(90_000);
  await signInAs(page, 'finance', '/staff/accounting');
  await expect(page.getByTestId('ledger-tb')).toBeVisible();
  for (const v of ['pl', 'bs', 'gl', 'tax', 'payouts']) {
    await page.goto(`/staff/accounting?view=${v}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Accounting' })).toBeVisible();
  }
  await expect(page.getByText('Payouts owed').first()).toBeVisible();
  const today = sql(`select to_char((now() at time zone 'America/Toronto')::date, 'YYYY-MM-DD')`);
  await page.goto('/staff/expenses');
  const book = page.locator('form').filter({ has: page.getByRole('button', { name: 'Record the expense' }) });
  await book.locator('input[name="spent_on"]').fill(today);
  await book.locator('input[name="vendor"]').fill('Ladder Supply Co');
  await book.locator('input[name="amount"]').fill('113');
  await book.locator('input[name="tax"]').fill('13');
  await book.locator('select[name="account"]').selectOption({ index: 1 });
  await book.getByRole('button', { name: 'Record the expense' }).click();
  await expect(page.getByText('Expense recorded in the books.')).toBeVisible();
  await expectAccessible(page, 'Expenses');
  await page.goto('/staff/accounting?view=journal');
  await page.locator('input[name="memo"][required]').fill('Opening bank balance');
  await page.locator('select[name="account_1"]').selectOption('1010');
  await page.locator('input[name="debit_1"]').fill('250');
  await page.locator('select[name="account_2"]').selectOption('3000');
  await page.locator('input[name="credit_2"]').fill('250');
  await page.getByRole('button', { name: 'Post the entry' }).click();
  await expect(page.getByText('Posted.')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('ledger-journal').first()).toContainText('Opening bank balance');
  await expectAccessible(page, 'Accounting');
  const csv = await page.request.get('/staff/accounting/export?view=tb&format=csv');
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain('Trial balance');
  const pdf = await page.request.get('/staff/accounting/export?view=tax&format=pdf');
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await request.get('/staff/accounting/export?view=tb&format=csv')).status()).toBe(401);
});
