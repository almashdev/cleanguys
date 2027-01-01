import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, signInClient, sql, unique } from './helpers';
import { nextStep } from './quote-form';

// 0120, 0128 and 0129 end to end at 375 and 1440 with axe: the weather flag and "Offer another day", the crew's day,
// and a referral partner from the invite to the payout Finance prepare.
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const TODAY = `(now() at time zone 'America/Toronto')::date`;

test('a windy day is flagged, Dispatch offer another day, the crew open their route', async ({ page, browser, baseURL }, info) => {
  test.setTimeout(120_000);
  const tag = unique('ops');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, contact_name)
    values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550170', 'active', '{gutter-cleaning}', '{oakville}', 'Sam Crew') returning id`).split('\n')[0]!;
  sql(`insert into app.crew_hours (fleet_id, weekday, starts, ends) select '${crew}', d, '08:00', '18:00' from generate_series(0, 6) d on conflict do nothing`);
  const job = (n: number, days: number, start: string) => sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, customer_id, fleet_id, scheduled_date, scheduled_time_start, scheduled_time_end)
    values ('CG-J-W${n}${tag.slice(-6)}', '${tag}-c${n}@example.test', '{"line1":"${n} Oak St","city":"Oakville"}', 'gutter_cleaning', 'scheduled', 565, app.customer_for('${tag}-c${n}@example.test', 'Cleo Client', '+14165550161'),
    '${crew}', ${TODAY} + ${days}, '${start}', '${start}'::time + interval '1 hour') returning id`).split('\n')[0]!;
  const windy = job(1, 1, '09:00'); job(2, 0, '13:00'); job(3, 0, '09:00');
  sql(`select app.weather_save(jsonb_build_object('stations', jsonb_build_array(jsonb_build_object('name', 'Oakville', 'lat', 43.45, 'lng', -79.68, 'days', (select jsonb_agg(jsonb_build_object('day', ${TODAY} + n,
    'wet_pct', 0, 'wind_kmh', case when n = 1 then 60 else 10 end, 'low_c', 5, 'high_c', 12, 'text', 'Test forecast.')) from generate_series(1, 4) n)))))`);
  await signInAs(page, 'dispatch', '/staff/schedule');
  await expect(page.getByTestId('crew-week').getByText('Weather: wind up to 60 km/h').filter({ visible: true }).first()).toBeVisible();
  await expectAccessible(page, 'the week with weather');
  await page.screenshot({ path: info.outputPath('schedule.png'), fullPage: true });
  await page.goto(`/staff/jobs/${windy}`);
  await expect(page.getByTestId('job-weather')).toContainText('wind up to 60 km/h');
  await page.getByRole('link', { name: /Offer another day/ }).click();
  await expect(page.getByText(/is filled in, not saved/)).toBeVisible();
  await expect(page.locator('input[name="date"]')).toHaveValue(sql(`select to_char(${TODAY} + 2, 'YYYY-MM-DD')`));
  expect(sql(`select scheduled_date = ${TODAY} + 1 from public.cleanguys_jobs where id = '${windy}'`)).toBe('t');
  await expectAccessible(page, 'a job with weather');
  await page.screenshot({ path: info.outputPath('job.png'), fullPage: true });
  await page.getByRole('button', { name: 'Save the new schedule' }).click();
  await expect(page.getByText('Scheduled. The client and the company have the date by email.')).toBeVisible();
  expect(sql(`select scheduled_date = ${TODAY} + 2 from public.cleanguys_jobs where id = '${windy}'`)).toBe('t');

  const token = `e2e${tag.replace(/[^a-z0-9]/g, '')}${'z'.repeat(40)}`.slice(0, 48);
  sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${sha(token)}', '${crew}', now() + interval '1 day')`);
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  await ctx.addCookies([{ name: 'cg_sub', value: token, url: baseURL! }]);
  const sub = await ctx.newPage();
  await sub.goto('/subcontractor');
  const day = sub.getByTestId('crew-day');
  await expect(day).toContainText('3 Oak St');
  expect((await day.innerText()).indexOf('3 Oak St')).toBeLessThan((await day.innerText()).indexOf('2 Oak St'));
  const maps = await sub.locator('a[href^="https://www.google.com/maps/dir/"]').evaluateAll((a) => a.map((x) => decodeURIComponent((x as HTMLAnchorElement).href).replaceAll('+', ' ')));
  expect(maps.some((h) => h.includes('3 Oak St') && h.includes('2 Oak St'))).toBe(true);
  await expectAccessible(sub, 'the crew day');
  await sub.screenshot({ path: info.outputPath('crew.png'), fullPage: true });
  await ctx.close();
});

test('a referral partner: added, sends a client, earns, and Finance prepare the payout', async ({ page }, info) => {
  test.setTimeout(120_000);
  const tag = unique('ref'); const email = `${tag}@example.test`;
  await signInAs(page, 'sales', '/staff/referrals');
  await page.getByLabel('Name').fill('Robin Referrer');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Add and send the link' }).click();
  await expect(page.getByText('Added. The link and the code are on the way by email.')).toBeVisible();
  const [partner, code, view] = sql(`select id, code, view_token from app.referral_partner where email = '${email}'`).split('|') as [string, string, string];
  // the client opens the link, looks around, and asks for a quote later in the visit
  await page.goto(`/quote?ref=${code}`);
  await expect(page.getByLabel('Referral code (optional)')).toHaveValue(code);
  await page.goto('/quote');
  await expect(page.getByLabel('Referral code (optional)')).toHaveValue(code);
  await page.getByRole('checkbox', { name: /^Gutter Cleaning/ }).check();
  await nextStep(page, 'Property');
  await nextStep(page, 'Contact');
  await page.locator('#name').fill('Casey Client');
  await page.locator('#email').fill(`${tag}-c@example.test`);
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toBeVisible();
  const lead = sql(`select id from app.lead where email = '${tag}-c@example.test' and referral_partner_id = '${partner}'`);
  expect(lead).not.toBe('');
  await signInAs(page, 'sales', `/staff/leads/${lead}`);
  await expect(page.getByTestId('lead-referred')).toHaveText('Robin Referrer');
  // the job itself is covered by quote-to-job.spec.ts: here it is done and paid
  sql(`with q as (insert into public.cleanguys_quotes (customer_email, customer_name, service_type, service_address, status, number, quote_request_id, customer_id, total_cents, tax_cents)
      select r.email, r.name, 'gutter_cleaning', '{"line1":"1 Oak St","city":"Oakville"}', 'booked', r.number, r.id, app.customer_for(r.email, r.name, null), 113000, 13000 from app.quote_request r where r.lead_id = '${lead}' returning id, customer_id, customer_email)
    insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, customer_id, quote_id)
      select 'CG-J-R${tag.slice(-6)}', customer_email, '{"line1":"1 Oak St","city":"Oakville"}', 'gutter_cleaning', 'completed', 1130, customer_id, id from q`);
  sql(`insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, recorded_by) select job_number, customer_id, 'manual', 'etransfer', 'succeeded', 113000, 113000, 'cad', (select id from app.staff limit 1)
    from public.cleanguys_jobs where job_number = 'CG-J-R${tag.slice(-6)}'`);
  await signInAs(page, 'finance', `/staff/referrals?id=${partner}`);
  await expect(page.getByTestId('referral-one')).toContainText('5% of $1,000.00');
  await expectAccessible(page, 'the referral desk');
  await page.screenshot({ path: info.outputPath('desk.png'), fullPage: true });
  await page.getByRole('button', { name: 'Prepare the payout' }).click();
  await expect(page.getByTestId('referral-one')).toContainText(`CG-R-${code}-1`);
  expect(sql(`select status || ' ' || amount_cents from app.payout where party_id = '${partner}'`)).toBe('pending 5000');
  await page.goto(`/refer/${view}`);
  await expect(page.getByTestId('referral-page')).toContainText('$50.00');
  await expect(page.locator('body')).not.toContainText('Casey');
  await expectAccessible(page, 'the partner page');
  await page.screenshot({ path: info.outputPath('partner.png'), fullPage: true });
});

test('the gate code shows to the crew of the job in the older portal, and goes away when the job is done', async ({ page }) => {
  const tag = unique('gate'); const email = `${tag}@example.test`; const code = `Gate ${tag.slice(-5)}`;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Gia Gate","city":"Oakville","access_notes":"${code}"}')`);
  const job = sql(`with f as (insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas) values ('${tag}', 'Crew ${tag}', '${tag}-crew@example.test', '+15550100171', 'active', '{gutter-cleaning}', '{oakville}') returning id),
    q as (insert into public.cleanguys_quotes (customer_email, customer_name, service_type, service_address, status, number, quote_request_id, customer_id, total_cents) select r.email, r.name, 'gutter_cleaning', '{"city":"Oakville"}', 'booked', r.number, r.id, app.customer_for(r.email, r.name, null), 10000 from app.quote_request r where r.email = '${email}' returning id, customer_id, customer_email)
    insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, customer_id, quote_id, fleet_id) select 'CG-J-G${tag.slice(-6)}', customer_email, '{"city":"Oakville"}', 'gutter_cleaning', 'scheduled', 100, customer_id, q.id, f.id from q, f returning id`).split('\n')[0]!;
  await signInClient(page, `${tag}-crew@example.test`);
  await page.goto(`/fleet/jobs/${job}`);
  await expect(page.getByTestId('access-notes')).toContainText(code);
  await expectAccessible(page, 'the crew job with a gate code');
  sql(`update public.cleanguys_jobs set status = 'completed' where id = '${job}'`);
  await page.reload();
  await expect(page.getByTestId('access-notes')).toHaveCount(0);
  expect(await page.content()).not.toContain(code);
});
