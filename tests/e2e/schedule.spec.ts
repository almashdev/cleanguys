import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// Scheduling (0044) end to end at 375 and 1440 with axe: Dispatch schedule a company, a clash is refused, booked
// anyway it shows on the week board and alerts Dispatch; a job is set to repeat; the company keeps its calendar.
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
test('Dispatch schedule with the calendar, a clash is refused or booked anyway, the company keeps its calendar', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const tag = unique('sch');
  const day = sql(`select to_char((now() at time zone 'America/Toronto')::date + 7 + ((3 - extract(dow from (now() at time zone 'America/Toronto')::date + 7)::integer + 7) % 7), 'YYYY-MM-DD')`);
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, contact_name)
    values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550170', 'active', '{gutter-cleaning}', '{oakville}', 'Sam Crew') returning id`).split('\n')[0]!;
  const job = (n: number) => sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, preferred_date, customer_id)
    values ('CG-J-S${n}${tag.slice(-6)}', '${tag}-c${n}@example.test', '{"line1":"${n} Oak St","city":"Oakville"}', 'gutter_cleaning', 'quote_accepted', 565, '${day}',
    app.customer_for('${tag}-c${n}@example.test', 'Cleo Client', '+14165550161')) returning id`).split('\n')[0]!;
  const [a, b] = [job(1), job(2)];
  await signInAs(page, 'dispatch', `/staff/jobs/${a}`);
  const schedule = async (start: string, end: string) => {
    const form = page.locator('form').filter({ has: page.locator('input[name="date"]') });
    await form.locator('select[name="fleet_id"]').selectOption(crew);
    await form.locator('input[name="date"]').fill(day);
    await form.locator('input[name="start"]').fill(start);
    await form.locator('input[name="end"]').fill(end);
  };
  await schedule('09:00', '11:00');
  await page.getByRole('button', { name: 'Schedule the job' }).click();
  await expect(page.getByText('Scheduled. The client and the company have the date by email.')).toBeVisible();
  await page.goto(`/staff/jobs/${b}`);
  await schedule('10:00', '12:00');
  await page.getByRole('button', { name: 'Schedule the job' }).click();
  await expect(page.getByText(/This crew is not available then: Busy with job/)).toBeVisible();
  // the nearest free time fills the form; then the taken one is booked anyway
  const instead = page.getByTestId('free-instead').getByRole('button');
  await expect(instead.first()).toContainText('at 11:30 a.m.');
  await instead.first().click();
  await expect(page.locator('form input[name="start"]')).toHaveValue('11:30');
  await schedule('10:00', '12:00');
  await page.getByRole('checkbox', { name: 'Book anyway' }).check();
  await page.getByLabel('Why (only when you book anyway)').fill('A second van comes');
  await page.getByRole('button', { name: 'Schedule the job' }).click();
  await expect(page.getByText('Scheduled. The client and the company have the date by email.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'Calendar clash' })).toBeVisible();
  await expect(page.getByTestId('booked-anyway')).toContainText('A second van comes');
  expect(Number(sql(`select count(*) from app.alert where code = 'staff_calendar_conflict' and url = '/staff/jobs/${b}'`))).toBeGreaterThan(0);
  await expectAccessible(page, 'a job with a clash');
  await page.getByRole('button', { name: 'Repeat this job' }).click();
  await expect(page.getByText(/every 4 weeks, next/)).toBeVisible();
  await page.goto(`/staff/schedule?from=${day}`);
  await expect(page.getByTestId('crew-week').getByText(/Clash:/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByTestId('series-list')).toContainText(`Crew ${tag}`);
  await expectAccessible(page, 'the week board');

  // the company: its calendar, time off
  const token = `e2e${tag.replace(/[^a-z0-9]/g, '')}${'y'.repeat(40)}`.slice(0, 48);
  sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${sha(token)}', '${crew}', now() + interval '1 day')`);
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const sub = await ctx.newPage();
  await ctx.addCookies([{ name: 'cg_sub', value: token, url: baseURL! }]);
  await sub.goto('/subcontractor/calendar');
  await expect(sub.getByTestId('sub-calendar')).toContainText('CG-J-S1');
  await sub.getByLabel('First day').fill(day);
  await sub.getByRole('button', { name: 'Add time off' }).click();
  await expect(sub.getByText(/Time off saved/)).toBeVisible();
  await expectAccessible(sub, 'the company calendar');
  await ctx.close();
});
