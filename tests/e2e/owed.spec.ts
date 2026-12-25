import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, signInClient, sql, unique } from './helpers';

// What a client owes (0164) at 375 and 1440 with axe: every open amount with its own Pay button, a price that changes after
// the job, a change saved without an email, and a quote that is changed, closed and asked for again.
test('a client sees each open amount, pays one, and a price change follows them', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const tag = unique('owe'); const t = tag.replace(/[^a-z0-9]/g, '').slice(-10).toUpperCase(); const client = `${tag}@example.test`;
  sql(`do $$ declare c uuid; j uuid; begin
    insert into public.cleanguys_customers (name, email, phone, address, city) values ('Olive ${t}', '${client}', '+14165550123', '1 Test Lane', 'Oakville') returning id into c;
    insert into public.cleanguys_jobs (job_number, customer_id, customer_email, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad)
      select '${t}-' || x.k, c, '${client}', 'completed', '{"line1":"1 Test Lane","city":"Oakville"}', x.s, (now() at time zone 'America/Toronto')::date - 2, x.p, x.p
      from (values ('A', 'window_cleaning', 200), ('B', 'gutter_cleaning', 113)) x (k, s, p);
    for j in select id from public.cleanguys_jobs where job_number like '${t}-%' loop perform app.invoice_make(jsonb_build_object('job_id', j)); end loop;
  end $$`);
  const job = sql(`select id from public.cleanguys_jobs where job_number = '${t}-B'`);
  const mails = (template: string) => sql(`select count(*) from app.notification_outbox where to_address = '${client}' and template = '${template}'`);

  await signInClient(page, client);
  await page.goto('/account');
  await expect(page.getByTestId('owed').getByRole('listitem')).toHaveCount(2);
  await expect(page.getByTestId('owed-total')).toHaveText('Total $313.00');
  await expect(page.getByTestId('owed').getByRole('link', { name: 'Pay $200.00' })).toBeVisible();
  await expectAccessible(page, 'the account with two open amounts');

  // the job's own page: Pay opens its invoice, and paying it again in another tab lands on the paid page
  await page.goto(`/account/jobs/${job}`);
  await expect(page.getByTestId('owed').getByRole('listitem')).toHaveCount(1);
  await expectAccessible(page, 'a job with an open amount');
  await page.getByTestId('owed').getByRole('link', { name: 'Pay $113.00' }).click();
  await page.waitForURL(/\/invoice\//);
  const invoice = new URL(page.url()).pathname;
  const other = await page.context().newPage();
  await other.goto(invoice);
  await page.getByRole('button', { name: /^Pay \$113\.00/ }).click();
  await page.waitForURL(/\/pay\//);
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await expect(page.getByTestId('paid')).toContainText('Paid: $113.00');
  await other.getByRole('button', { name: /^Pay \$113\.00/ }).click();
  await expect(other.getByText(/^Paid/).first()).toBeVisible();
  await expect(other.getByRole('button', { name: /^Pay \$/ })).toHaveCount(0);
  await other.close();

  // dearer without an email: the client's page has it, the job says it was not emailed, one press sends it
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const desk = await ctx.newPage();
  await signInAs(desk, 'finance', `/staff/jobs/${job}`);
  const change = async (kind: string, label: string, amount: string, tell: boolean) => {
    const form = desk.locator('form', { has: desk.getByRole('button', { name: 'Change the price' }) });
    await form.locator('select[name="kind"]').selectOption(kind);
    await form.getByLabel(/^What for/).fill(label);
    await form.getByLabel(/^Price before tax/).fill(amount);
    await form.getByLabel('Tell the client by email').setChecked(tell);
    await form.getByRole('button', { name: 'Change the price' }).click();
  };
  await change('extra', 'Two more windows', '50', false);
  await expect(desk.getByTestId('not-emailed')).toBeVisible();
  expect(mails('client_extra_charge'), 'saved without an email').toBe('0');
  await expectAccessible(desk, 'the job with a change that was not emailed');
  await page.goto('/account');
  await expect(page.getByTestId('owed-total')).toHaveText('Total $256.50');
  await desk.getByRole('button', { name: 'Email it now' }).click();
  await expect.poll(() => mails('client_extra_charge')).toBe('1');
  await desk.reload();
  await expect(desk.getByTestId('not-emailed')).toHaveCount(0);

  // cheaper than what was paid: one refund waits for approval and the client reads that it is coming
  await change('less', 'One window was left out', '70', true);
  await expect.poll(() => sql(`select string_agg(status || ':' || amount_cents, ',') from app.refund_ask where job_id = '${job}'`)).toBe('waiting:2260');
  await page.goto(`/account/jobs/${job}`);
  await expect(page.getByTestId('job-refunds')).toContainText('$22.60 is coming back to you.');
  await expect(page.getByTestId('owed')).toHaveCount(0);
  await expectAccessible(page, 'a job with money coming back');

  // the amount on the approvals page changes while it is open: the press is refused and names the new one
  await desk.goto('/staff/approvals');
  const row = desk.getByRole('listitem').filter({ hasText: `${t}-B` });
  await expect(row).toContainText('$22.60');
  sql(`do $$ begin insert into app.job_charge (job_id, kind, label, amount_cents, tax_cents) values ('${job}', 'less', 'A discount', -1000, -130); perform app.job_price_follow('${job}'); end $$`);
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByText('The amount is now $33.90. Check it again.')).toBeVisible();
  await expectAccessible(desk, 'the approvals page with a changed amount');

  // the card cannot take the money back: Finance sends an e-Transfer and records it on the refund that failed
  sql(`update app.refund_ask set status = 'failed', error = 'The card is closed' where job_id = '${job}' and status = 'waiting'`);
  await desk.reload();
  await expect(desk.getByRole('listitem').filter({ hasText: `${t}-B` })).toHaveCount(2);
  await expectAccessible(desk, 'the approvals page with a refund that failed');
  await desk.getByRole('listitem').filter({ hasText: `${t}-B` }).getByRole('button', { name: 'I sent $33.90 by e-Transfer' }).click();
  await expect.poll(() => sql(`select string_agg(status || ':' || amount_cents, ',' order by status) from app.refund_ask where job_id = '${job}'`)).toBe('done:3390,withdrawn:3390');
  await ctx.close();
});

test('a sent quote is changed, closed and asked for again', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = `${unique('ask')}@example.test`;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Ona Test","city":"Oakville","address":"12 Test Lane"}')`);
  sql(`do $$ begin perform app.quote_draft(jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}'))); end $$`);
  const id = sql(`select id from public.cleanguys_quotes where customer_email = '${email}'`);
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const desk = await ctx.newPage();
  await signInAs(desk, 'sales', `/staff/quotes/${id}`);
  await desk.getByLabel('Line 1 work').fill('Gutter cleaning');
  await desk.getByLabel('Line 1 price each').fill('500');
  await desk.getByRole('button', { name: 'Save the quote' }).click();
  await expect(desk.getByTestId('staff-quote-total')).toHaveText('$565.00');
  await desk.getByRole('button', { name: 'Send to the client' }).click();
  await expect(desk.getByText(/^Sent /)).toBeVisible();
  const mails = () => sql(`select count(*) from app.notification_outbox where to_address = '${email}' and template = 'client_quote_ready'`);
  expect(mails()).toBe('1');

  await desk.getByLabel('Line 1 price each').fill('600');
  await desk.getByLabel('Tell the client by email').uncheck();
  await desk.getByRole('button', { name: "Save and update the client's quote" }).click();
  await expect(desk.getByTestId('not-emailed')).toBeVisible();
  expect(mails(), 'saved without an email').toBe('1');
  await expectAccessible(desk, 'a quote with a change that was not emailed');
  const token = sql(`select view_token from public.cleanguys_quotes where id = '${id}'`);
  await page.goto(`/q/${token}`);
  await expect(page.getByTestId('quote-total')).toHaveText('$678.00');
  await desk.getByRole('button', { name: 'Email it now' }).click();
  await expect.poll(mails).toBe('2');

  await desk.getByRole('button', { name: 'Withdraw' }).click();
  await expect.poll(() => sql(`select status from public.cleanguys_quotes where id = '${id}'`)).toBe('withdrawn');
  await page.reload();
  await expect(page.getByTestId('quote-closed')).toBeVisible();
  await page.getByRole('button', { name: 'Send me a fresh quote' }).click();
  await expect(page.getByTestId('asked-again')).toBeVisible();
  await expectAccessible(page, 'a closed quote asked for again');
  expect(sql(`select count(*) from app.todo where source = 'quote_again:${id}' and done_at is null`)).toBe('1');
  await ctx.close();
});
