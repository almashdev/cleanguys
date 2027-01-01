import { expect, test } from '@playwright/test';
import { expectAccessible, noOverflow, signInAs, sql, unique } from './helpers';

const shot = (name: string, width: number) => ({ path: `${process.env.E2E_SHOTS}/${name}-${width}.png`, fullPage: true });

// A company that joins (0182) at 375 and 1440 with axe: Dispatch reads whose turn it is and sends one reminder, and once it is active an
// Admin makes it the first choice. A booked job is then offered to it by itself.
test('the page of a company shows its step, and the first choice is offered a new job', async ({ page }) => {
  test.setTimeout(90_000);
  const width = page.viewportSize()!.width, tag = unique('join'), email = `${tag}@example.test`;
  const id = sql(`insert into public.cleanguys_fleets (name, slug, owner_email, contact_name, phone, status, services, service_areas) values ('Joiners ${tag}', '${tag}', '${email}', 'Pat Tester', '+14165550150', 'onboarding', '{gutter-cleaning}', '{oakville}') returning id`).split('\n')[0]!;
  await signInAs(page, 'dispatch', `/staff/subcontractors/${id}`);
  const steps = page.getByTestId('steps-card');
  await expect(steps).toContainText('Waiting on the company');
  await expectAccessible(page, 'a company that joins');
  if (process.env.E2E_SHOTS) await page.screenshot(shot('joining', width));
  await steps.getByRole('button', { name: 'Email a reminder' }).click();
  await expect(page.getByText('Reminder sent.')).toBeVisible();
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${email}' and template = 'subcontractor_step'`)).toBe('1');
  await page.waitForTimeout(600); // a real second try: a press within half a second is a double press and is never sent (kit ui/one-press)
  await steps.getByRole('button', { name: 'Email a reminder' }).click();
  await expect(page.getByText(/went out in the last day/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make it the first choice' })).toHaveCount(0);

  // its papers are approved: a company without them is paused by the same job that offers
  sql(`insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) select '${id}', k, 'sub-docs/${id}/' || k || '.pdf', current_date + 200, 'approved' from unnest(array['insurance', 'wsib']) k;
    update public.cleanguys_fleets set status = 'active' where id = '${id}'; insert into app.crew_hours (fleet_id, weekday, starts, ends) select '${id}', d, '06:00', '21:00' from generate_series(0, 6) d`);
  await signInAs(page, 'admin', `/staff/subcontractors/${id}`);
  await expect(steps).toHaveCount(0);
  await page.getByRole('button', { name: 'Make it the first choice' }).click();
  await expect(page.getByRole('button', { name: 'No first choice' })).toBeVisible();
  await expectAccessible(page, 'the first choice');
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, preferred_date)
    values ('CG-J-F${tag.split('-')[1]}', '${tag}-client@example.test', '{"line1":"9 Elm St","city":"Oakville"}', 'gutter_cleaning', 'quote_accepted', 565, (now() at time zone 'America/Toronto')::date + 3) returning id`).split('\n')[0]!;
  sql(`select public.server('job_sub_watch', '{}')`);
  expect(sql(`select count(*) from app.job_offer where job_id = '${job}' and fleet_id = '${id}' and status = 'open'`)).toBe('1');
  await page.getByRole('button', { name: 'No first choice' }).click();
  await expect(page.getByRole('button', { name: 'Make it the first choice' })).toBeVisible();
});

test('what two companies ask for a job stands side by side, and the lowest confirmed price is marked', async ({ page }) => {
  test.setTimeout(120_000);
  const width = page.viewportSize()!.width, tag = unique('bid'), number = `CG-J-B${tag.split('-')[1]}`;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, preferred_date)
    values ('${number}', '${tag}-client@example.test', '{"line1":"9 Elm St","city":"Oakville"}', 'gutter_cleaning', 'quote_accepted', 565, (now() at time zone 'America/Toronto')::date + 5) returning id`).split('\n')[0]!;
  await signInAs(page, 'dispatch', `/staff/jobs/${job}`);
  await page.getByRole('link', { name: 'Compare what companies ask for this job' }).click();
  await expect(page.getByLabel('The work')).toHaveValue(new RegExp(number));
  await expectAccessible(page, 'a job to compare');
  await page.getByRole('button', { name: 'Add it' }).click();
  const item = page.getByRole('region', { name: new RegExp(number) });
  await expect(item.getByText('No quote yet.')).toBeVisible();
  const form = item.getByTestId('quote-form');
  const quote = async (name: string, fill: () => Promise<void>) => {
    await item.getByTestId('quote-add').click();
    await form.locator('select').first().selectOption({ label: 'A new supplier' });
    await form.getByLabel('Their name').fill(name);
    await form.getByLabel('Kind of supplier').selectOption('crew');
    await fill();
    await expectAccessible(page, 'a quote to add'); await noOverflow(page);
    await form.getByRole('button', { name: 'Save the quote' }).click();
    await item.getByRole('button', { name: `Confirm the price of ${name}` }).click();
    await item.getByRole('button', { name: 'The price is right' }).click();
    await expect(item.getByRole('button', { name: `Confirm the price of ${name}` })).toHaveCount(0);
  };
  await quote(`North Crew ${tag}`, async () => {
    await form.getByLabel('Or paste their email or chat').fill('Hello, we can do it for CAD 420 before tax, done in 2 days.');
    await form.getByRole('button', { name: 'Fill in the form from it' }).click();
    await expect(form.getByLabel('Price for the whole job')).toHaveValue('420');
  });
  await quote(`South Crew ${tag}`, async () => { await form.getByLabel('Price for the whole job').fill('465'); await form.getByLabel('Currency').selectOption('CAD'); });
  await expect(item.locator('[data-best]')).toHaveCount(1);
  await expect(item.locator('[data-best]')).toContainText(`North Crew ${tag}`);
  await expect(item.getByRole('link', { name: `Job ${number}` })).toHaveAttribute('href', `/staff/jobs/${job}`);
  await expectAccessible(page, 'supplier prices');
  if (process.env.E2E_SHOTS) await page.screenshot(shot('prices', width));
  // the job is compared already: its link opens the list, not a second form
  await page.goto(`/staff/supplier-prices?job=${job}`);
  await expect(page.getByLabel('The work')).toHaveCount(0);

  await signInAs(page, 'sales', '/staff');
  await page.goto('/staff/supplier-prices');
  await expect(page.getByTestId('supplier-quotes')).toHaveCount(0);
  expect((await page.request.post('/api/staff/supplier-quotes', { headers: { origin: new URL(page.url()).origin, 'sec-fetch-site': 'same-origin' }, data: { what: 'item', title: 'Not mine', work: false } })).status()).toBe(422);
});
