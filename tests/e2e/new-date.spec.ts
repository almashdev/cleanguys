import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, signInClient, sql } from './helpers';

// 0219: Dispatch asks for another day, the client says yes on the job page, and the job moves. Then what Sales and Admins got:
// a request declined with a reason, the change of the terms, and the address that does not work.
test('a new date: asked, answered, moved', async ({ page, browser }, info) => {
  const t = `ND${info.project.name.slice(0, 1).toUpperCase()}${Date.now() % 100000}`, email = `${t.toLowerCase()}@example.test`;
  sql(`insert into public.cleanguys_customers (email, name, welcomed_at) values ('${email}', 'Nina Newdate', now());
    insert into public.cleanguys_jobs (job_number, customer_id, customer_email, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad)
      select '${t}', id, email, 'scheduled', '{"line1":"12 Sample Street","city":"Ajax"}', 'gutter_cleaning', current_date + 9, 100, 113 from public.cleanguys_customers where email = '${email}'`);
  const job = sql(`select id from public.cleanguys_jobs where job_number = '${t}'`), day = sql(`select (current_date + 12)::text`);
  await signInAs(page, 'dispatch', `/staff/jobs/${job}`);
  await page.getByText('Ask the client for another day', { exact: true }).click();
  await page.getByLabel('New date').fill(day);
  await page.getByLabel('Why (the client reads it)').fill('Rain is on the way.');
  await page.getByRole('button', { name: 'Ask the client', exact: true }).click();
  await expect(page.getByTestId('date-proposals')).toContainText('We asked for');
  await expectAccessible(page, 'a job with a date that waits');
  const own = await (await browser.newContext({ viewport: page.viewportSize(), baseURL: info.project.use.baseURL, userAgent: info.project.use.userAgent })).newPage();
  await signInClient(own, email);
  await own.goto(sql(`select vars ->> 'url' from app.notification_outbox where template = 'client_date_proposed' and to_address = '${email}'`));
  await expect(own.getByTestId('date-proposal')).toContainText('Rain is on the way.');
  await own.getByText('That day does not work', { exact: true }).click();
  await expectAccessible(own, 'a new date to answer');
  await own.screenshot({ path: info.outputPath('client.png'), fullPage: true });
  await own.getByRole('button', { name: 'Yes, that day works' }).click();
  await expect.poll(() => sql(`select scheduled_date from public.cleanguys_jobs where id = '${job}'`)).toBe(day);
  await own.reload();
  await expect(own.getByTestId('date-proposal')).toHaveCount(0);
  await own.context().close();
});

test('a request declined, the terms and a bounced address', async ({ page }, info) => {
  const t = `dr${info.project.name.slice(0, 1)}${Date.now() % 100000}`;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${t}@example.test","name":"Rae Request","city":"Ajax"}'); insert into app.notification_outbox (to_address, category, template, vars, status, sent_at) values ('${t}-gone@example.test', 'transactional', 'client_message_received', '{}', 'sent', now()); select public.server('mail_event', '{"events":[{"kind":"bounce","email":"${t}-gone@example.test"}]}')`);
  await signInAs(page, 'sales', `/staff/leads/${sql(`select lead_id from app.quote_request where email = '${t}@example.test'`)}`);
  await page.getByText('We cannot do this one', { exact: true }).click();
  await page.getByLabel('Reason (the client reads it)').fill('The roof is too steep for our ladders.');
  await expectAccessible(page, 'a request to decline');
  await page.screenshot({ path: info.outputPath('lead.png'), fullPage: true });
  await page.getByRole('button', { name: 'Decline the request' }).click();
  await expect.poll(() => sql(`select status from app.quote_request where email = '${t}@example.test'`)).toBe('declined');
  await signInAs(page, 'admin', '/admin/fleets');
  await page.getByText('Announce a change', { exact: true }).click();
  await page.getByLabel('What changes').fill(`Photos ${t}`);
  await page.getByLabel('The change in full').fill('Send the photos of a job within one day.');
  await page.getByLabel('From', { exact: true }).fill(sql('select (current_date + 20)::text'));
  await page.getByRole('button', { name: 'Tell every company' }).click();
  await expect(page.getByTestId('desk-terms')).toContainText(`Photos ${t}`);
  await expectAccessible(page, 'crews with a change of the terms');
  await page.screenshot({ path: info.outputPath('terms.png'), fullPage: true });
  await page.goto('/admin/logs');
  await expect(page.getByTestId('undelivered')).toContainText(`${t}-gone@example.test`);
  await expectAccessible(page, 'logs with a bounced address');
});
