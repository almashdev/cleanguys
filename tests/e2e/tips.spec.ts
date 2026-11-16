import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// Tips (0045) end to end at 375 and 1440 with axe: a 15 percent tip at checkout in the same card payment, a tip of the
// client's own from the job-done link, the split on the job, and Finance's Tips page.
test('a client tips at checkout and from the link; the tip is split and shows to staff', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const tag = unique('tip');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas) values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550171', 'active', '{gutter-cleaning}', '{oakville}') returning id`).split('\n')[0]!;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, scheduled_date, fleet_id, customer_id)
    values ('CG-J-T${tag.slice(-6)}', '${tag}-c@example.test', '{"line1":"3 Pine St","city":"Oakville"}', 'gutter_cleaning', 'completed', 565, (now() at time zone 'America/Toronto')::date, '${crew}',
    app.customer_for('${tag}-c@example.test', 'Tia Client', '+14165550162')) returning id`).split('\n')[0]!;
  const inv = sql(`insert into public.cleanguys_invoices (job_id, customer_email, amount_cad, status, due_date, kind) values ('${job}', '${tag}-c@example.test', 565, 'sent', current_date + 14, 'final') returning view_token`).split('\n')[0]!;

  // checkout: 15 percent of $500 before tax
  await page.goto(`/invoice/${inv}`);
  await page.getByLabel('15% ($75.00)').check();
  await expectAccessible(page, 'the invoice with tips');
  await page.getByRole('button', { name: 'Pay $565.00 by card' }).click();
  await page.waitForURL(/\/pay\//);
  await page.getByRole('button', { name: 'Pay $640.00' }).click();
  await expect(page.getByTestId('paid')).toContainText('Paid: $640.00');
  await expect.poll(() => sql(`select status from public.cleanguys_invoices where view_token = '${inv}'`)).toBe('paid');
  expect(sql(`select string_agg(kind || ':' || cents, ',' order by kind) from app.tip_share s join app.tip t on t.id = s.tip_id where t.job_id = '${job}'`)).toBe('company:3750,crew:3750');

  // the job-done link: an amount of their own
  const token = sql(`select tip_token from public.cleanguys_jobs where id = '${job}'`);
  await page.goto(`/tip/${token}`);
  await expect(page.getByTestId('tip-thanks')).toContainText('$75.00');
  await page.getByLabel('Another amount').check();
  await page.getByLabel(/Your amount in dollars/).fill('20');
  await expectAccessible(page, 'the tip page');
  await page.getByRole('button', { name: 'Continue to pay the tip' }).click();
  await page.waitForURL(/\/pay\//);
  await expect(page.getByRole('heading', { name: 'Pay your tip' })).toBeVisible();
  await page.getByRole('button', { name: 'Pay $20.00' }).click();
  await expect(page.getByTestId('paid')).toContainText('Your tip goes to the people who did your job');
  expect(sql(`select sum(amount_cents)::text from app.tip where job_id = '${job}' and status = 'paid'`)).toBe('9500');

  // staff: the job's tips and Finance's Tips page
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const finance = await ctx.newPage();
  await signInAs(finance, 'finance', `/staff/jobs/${job}`);
  await expect(finance.getByTestId('job-tips')).toContainText('$75.00');
  await finance.goto('/staff/tips');
  await expect(finance.getByTestId('all-tips')).toContainText(`CG-J-T${tag.slice(-6)}`);
  await expectAccessible(finance, 'Tips');
  await ctx.close();
});
