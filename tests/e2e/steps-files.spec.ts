import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// 0272 and 0273 at 375 and 1440 with axe: Dispatch put a step right and take it back, put a hold on the files; an Admin reads
// what would be deleted. Deleting stays off.
test('Dispatch put a job step right and hold the files, an Admin sees what would be deleted', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const tag = unique('stp');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, contact_name)
    values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550170', 'active', '{gutter-cleaning}', '{oakville}', 'Sam Crew') returning id`).split('\n')[0]!;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, scheduled_date, customer_id, fleet_id, created_at)
    values ('CG-J-P${tag.slice(-6)}', '${tag}-c@example.test', '{"line1":"1 Oak St","city":"Oakville"}', 'gutter_cleaning', 'scheduled', 565, (now() at time zone 'America/Toronto')::date,
    app.customer_for('${tag}-c@example.test', 'Cleo Client', '+14165550161'), '${crew}', now() - interval '3 days') returning id`).split('\n')[0]!;
  sql(`insert into public.cleanguys_job_photos (job_id, photo_type, storage_key, uploaded_at) values ('${job}', 'before', 'job-photos/${tag}/a.jpg', now() - interval '40 months')`);
  // making the job scheduled wrote one email to the client; putting a step right writes none
  const emails = () => sql(`select count(*) from app.notification_outbox where to_address in ('${tag}@example.test', '${tag}-c@example.test')`);
  const before = emails();
  await signInAs(page, 'dispatch', `/staff/jobs/${job}`);
  const steps = page.locator('#steps');
  const put = async (to: string) => {
    if (!(await steps.getByLabel('What to change').isVisible())) await steps.getByText('Put a step right', { exact: true }).click();
    await steps.getByLabel('What to change').selectOption(to);
    await steps.getByLabel('Why').fill('The crew forgot to press it');
    await steps.getByRole('button', { name: 'Save the step' }).click();
  };
  await put('en_route');
  await expect(page.getByText('The job is on the way now. Nobody was told.')).toBeVisible();
  await expect(steps.getByTestId('job-steps')).toContainText('The crew forgot to press it');
  await put('scheduled');
  await expect(page.getByText('The job is scheduled now. Nobody was told.')).toBeVisible();
  expect(emails()).toBe(before);
  await page.getByText('Put a hold on the files', { exact: true }).click();
  await page.getByLabel('Why', { exact: true }).last().fill('A letter from a lawyer');
  await page.getByRole('button', { name: 'Put the hold on' }).click();
  await expect(page.getByTestId('file-hold')).toContainText('A letter from a lawyer');
  await expectAccessible(page, 'a job with its steps and a hold');

  const ctx = await browser.newContext({ viewport: page.viewportSize()!, baseURL: baseURL! });
  const admin = await ctx.newPage();
  await signInAs(admin, 'admin', '/admin/files');
  await expect(admin.getByRole('heading', { name: 'Deleting is off' })).toBeVisible();
  await expect(admin.getByTestId('files-due')).toContainText('Nothing is deleted.');
  await expect(admin.getByText('A letter from a lawyer').first()).toBeVisible();
  await expectAccessible(admin, 'the files kept page');
  expect(sql(`select value #>> '{}' from app.settings where key = 'files_delete_on'`)).toBe('false');
  await ctx.close();
});
