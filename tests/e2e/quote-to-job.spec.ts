import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// R2 acceptance: Sales build and send a quote from a request; the client accepts it by the private link, signs the
// service agreement and pays the deposit; the job lands on the Dispatch list unscheduled with a To-do.
test('a quote is accepted, signed and paid, and the job is on the Dispatch list with a To-do', async ({ page, browser }) => {
  const tag = unique('remy');
  const email = `${tag}@example.test`;
  const name = `Remy ${tag.split('-')[1]}`;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"${name}","city":"Oakville","address":"12 Test Lane"}')`);
  const leadId = sql(`select lead_id from app.quote_request where email = '${email}'`);

  // Sales build the quote from the lead and send it
  const staffCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const staff = await staffCtx.newPage();
  await signInAs(staff, 'sales', `/staff/leads/${leadId}`);
  await staff.getByRole('button', { name: 'Take this lead' }).click();
  await staff.getByRole('button', { name: 'Build the quote' }).click();
  await staff.waitForURL(/\/staff\/quotes\/[0-9a-f-]{36}$/);
  await staff.getByLabel('Line 1 work').fill('Gutter cleaning, two storey');
  await staff.getByLabel('Line 1 price each').fill('500');
  await staff.getByLabel('Line 2 work').fill('Downspout flush');
  await staff.getByLabel('Line 2 type').selectOption('addon');
  await staff.getByLabel('Line 2 quantity').fill('4');
  await staff.getByLabel('Line 2 price each').fill('25');
  await staff.getByRole('button', { name: 'Save the quote' }).click();
  await expect(staff.getByTestId('staff-quote-total')).toHaveText('$678.00');
  await expectAccessible(staff, 'the quote builder');
  await staff.getByRole('button', { name: 'Send to the client' }).click();
  await expect(staff.getByText(/^Sent /)).toBeVisible();
  const url = sql(`select vars ->> 'quote_url' from app.notification_outbox where template = 'client_quote_ready' and to_address = '${email}'`);
  expect(url).toMatch(/\/q\/[0-9a-f-]{36}$/);

  // the client: pick a date, accept the terms, sign, pay the deposit
  await page.goto(new URL(url).pathname);
  await expect(page.getByTestId('quote-total')).toHaveText('$678.00');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expectAccessible(page, 'the quote page');
  const date = sql(`select to_char((now() at time zone 'America/Toronto')::date + 12, 'YYYY-MM-DD')`);
  await page.getByLabel('The date you would like us to come').fill(date);
  await page.getByRole('button', { name: 'Continue to the agreement' }).click();
  await expect(page.getByText('Tick the box to accept the service terms.')).toBeVisible();
  await page.getByLabel(/I accept the service terms/).check();
  await page.getByRole('button', { name: 'Continue to the agreement' }).click();
  await page.waitForURL(/\/sign\//);
  await expect(page.getByTestId('agreement')).toContainText('Gutter Cleaning');
  await expect(page.getByTestId('agreement')).toContainText('$678.00');
  await expectAccessible(page, 'the sign page');
  await page.getByLabel('Type your full name to sign').fill(name);
  await page.getByLabel(/I agree to sign this document electronically/).check();
  await page.getByRole('button', { name: 'Sign the agreement' }).click();
  await page.waitForURL(/\/q\/.*signed=1/);
  await expect(page.getByText('Thank you, the agreement is signed.')).toBeVisible();
  await page.getByRole('button', { name: 'Pay the $169.50 deposit' }).click();
  await page.waitForURL(/\/pay\//);
  await expectAccessible(page, 'the pay page');
  await page.getByRole('button', { name: 'Pay $169.50' }).click();
  await expect(page.getByTestId('paid')).toContainText('Paid: $169.50');

  // the job is booked, unscheduled, with a Dispatch To-do, and the client's emails are queued
  const jobId = sql(`select job_id from public.cleanguys_quotes where customer_email = '${email}'`);
  expect(sql(`select status from public.cleanguys_jobs where id = '${jobId}'`)).toBe('quote_accepted');
  expect(sql(`select count(*) from app.todo where job_id = '${jobId}' and kind = 'job_schedule' and role = 'dispatch' and done_at is null`)).toBe('1');
  expect(sql(`select string_agg(template, ',' order by template) from app.notification_outbox where to_address = '${email}' and template in ('client_agreement_signed', 'client_payment_receipt', 'client_booking_confirmed')`))
    .toBe('client_agreement_signed,client_booking_confirmed,client_payment_receipt');
  await page.getByRole('link', { name: 'See your booking' }).click();
  await expect(page.getByTestId('quote-booked')).toBeVisible();

  const dispatchCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const dispatch = await dispatchCtx.newPage();
  await signInAs(dispatch, 'dispatch', '/staff/jobs');
  const row = dispatch.getByTestId('jobs-list').getByRole('listitem').filter({ hasText: name });
  await expect(row).toContainText('quote accepted');
  await expectAccessible(dispatch, 'the Dispatch list');
  await row.getByRole('link').click();
  await expect(dispatch.getByText(/Schedule job CG-J-/)).toBeVisible();
  await expectAccessible(dispatch, 'a job');
  await Promise.all([staffCtx.close(), dispatchCtx.close()]);
});

test('a refund above the Finance limit waits for an Admin, never the one who asked', async ({ page, browser }) => {
  const email = `${unique('fay')}@example.test`;
  // a booked job with a $169.50 card deposit, made the way the flow above makes it
  sql(`select public.server('submit_quote_request', '{"service":"window-cleaning","email":"${email}","name":"Fay Test","city":"Ajax"}')`);
  const jobId = sql(`do $$ declare q record; r record; begin
    perform app.quote_draft(jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}')));
    select * into q from public.cleanguys_quotes where customer_email = '${email}';
    update public.cleanguys_quotes set status = 'sent', expires_at = now() + interval '5 days', signed_at = now(), deposit_cents = 30000, total_cents = 120000 where id = q.id;
    perform public.server('deposit_begin', jsonb_build_object('token', q.view_token, 'token_sha256', md5('${email}') || md5('${email}')));
    select * into r from app.payment_request where reference = q.number and status = 'open';
    perform public.server('kit_payreq_attach', jsonb_build_object('p_id', r.id, 'p_intent', 'pi_e2e_' || replace(r.id::text, '-', '')));
    perform public.server('kit_payreq_settle', jsonb_build_object('p_id', r.id, 'p_intent', jsonb_build_object('id', 'pi_e2e_' || replace(r.id::text, '-', ''), 'status', 'succeeded', 'amount', 30000, 'amount_received', 30000)));
  end $$; select job_id from public.cleanguys_quotes where customer_email = '${email}'`).split('\n').pop()!;
  await signInAs(page, 'finance', `/staff/jobs/${jobId}`);
  await page.getByLabel('Amount ($)').last().fill('260');
  await page.getByRole('textbox', { name: 'Why', exact: true }).first().fill('Two windows were missed');
  await page.getByRole('button', { name: 'Refund' }).click();
  await expect(page.getByText('It waits for an Admin who did not ask for it.')).toBeVisible();
  const jobNumber = sql(`select job_number from public.cleanguys_jobs where id = '${jobId}'`);
  await page.goto('/staff/approvals');
  const mine = page.getByRole('listitem').filter({ hasText: `on ${jobNumber}` });
  await expect(mine.getByText('waits for another person')).toBeVisible();
  await expect(mine.getByRole('button', { name: 'Save' })).toHaveCount(0);
  const adminCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const admin = await adminCtx.newPage();
  await signInAs(admin, 'admin', '/staff/approvals');
  await expect(admin.getByRole('listitem').filter({ hasText: `on ${jobNumber}` }).getByRole('button', { name: 'Save' })).toBeVisible();
  await expectAccessible(admin, 'Approvals');
  // approved, and the card company's answer was lost: the same refund is checked again from here (0137)
  sql(`update app.refund_ask set status = 'approved', error = 'fetch failed' where job_id = '${jobId}'`);
  await admin.reload();
  const open = admin.getByRole('listitem').filter({ hasText: `on ${jobNumber}` });
  await expect(open.getByText('No clear answer yet')).toBeVisible();
  await expectAccessible(admin, 'Approvals with an open refund');
  await open.getByRole('button', { name: 'Check again' }).click();
  await expect(open.getByText('failed', { exact: true })).toBeVisible();   // the pretend processor does not know this payment: a clear no
  expect(sql(`select status from app.refund_ask where job_id = '${jobId}'`)).toBe('failed');
  await adminCtx.close();
});
