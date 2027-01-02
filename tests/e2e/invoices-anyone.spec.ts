import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// Invoices to anyone (0265) and expenses with a receipt (0268) at 375 and 1440 with axe.
test('Finance writes an invoice, the client opens it, a payment by hand closes it; Sales cannot open the page', async ({ page }) => {
  test.setTimeout(90_000);
  const email = `${unique('buyer')}@example.test`;
  await signInAs(page, 'finance', '/staff/invoices');
  await page.getByLabel('Person', { exact: true }).fill('Robin Buyer');
  await page.getByLabel('Email the invoice to').fill(email);
  await page.getByLabel('What it is for').fill('Lobby glass');
  await page.getByLabel('What', { exact: true }).fill('Lobby glass');
  await page.getByLabel('How many').fill('2');
  await page.getByLabel('Price each ($)').fill('100');
  await expect(page.getByTestId('invoice-total')).toContainText('$226.00');
  await page.getByRole('button', { name: 'Send the invoice of $226.00' }).click();
  await expect(page.getByText(/of \$226\.00 is made/)).toBeVisible();
  await expectAccessible(page, 'Invoices');
  const [id, token, number] = sql(`select id || '|' || view_token || '|' || number from public.cleanguys_invoices where customer_email = '${email}'`).split('|');
  await page.goto(`/invoice/${token}`);
  await expect(page.getByText('Lobby glass').first()).toBeVisible();
  await expect(page.getByText('$226.00').first()).toBeVisible();
  await expectAccessible(page, 'Invoice page');
  expect((await page.request.get(`/invoice/${token}/pdf`)).headers()['content-type']).toBe('application/pdf');
  await page.goto(`/staff/invoices?on=${id}`);
  await page.locator(`[id="${id}"]`).getByRole('button', { name: 'Record the payment' }).click();
  await expect.poll(() => sql(`select status from public.cleanguys_invoices where id = '${id}'`), { message: number }).toBe('paid');
  await page.goto('/staff/invoices?view=repeat');
  await expect(page.getByTestId('billing-switches')).toContainText('Billing by itself is off');
  await expectAccessible(page, 'Repeat billing');
  await page.goto('/staff/statements');
  await expect(page.getByRole('heading', { level: 1, name: 'Company statements' })).toBeVisible();
  await expectAccessible(page, 'Company statements');
  await signInAs(page, 'sales', '/staff');
  await page.goto('/staff/invoices');
  await expect(page.getByTestId('invoice-total')).toHaveCount(0);
});

test('a staff member sends a receipt and Finance books it', async ({ page }) => {
  const vendor = unique('Shop');
  await signInAs(page, 'sales', '/staff/expenses');
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Send it to Finance' }) });
  await form.locator('input[name="vendor"]').fill(vendor);
  await form.locator('input[name="amount"]').fill('11.30');
  await form.locator('input[name="tax"]').fill('1.30');
  await form.locator('input[name="memo"]').fill('Soap for a demo');
  await form.locator('input[name="receipt"]').setInputFiles({ name: 'receipt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n') });
  await form.getByRole('button', { name: 'Send it to Finance' }).click();
  await expect(page.getByText('Sent. Finance books it')).toBeVisible();
  await expectAccessible(page, 'Expenses for Sales');
  await signInAs(page, 'finance', '/staff/expenses');
  const row = page.getByTestId('expenses').locator('li').filter({ hasText: vendor });
  await row.locator('select[name="account"]').selectOption({ index: 1 });
  await row.getByRole('button', { name: 'Book it' }).click();
  await expect.poll(() => sql(`select status from app.expense where vendor = '${vendor}'`)).toBe('booked');
});
