import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, noOverflow, signInAs, signInClient, sql, unique } from './helpers';

// The start of a job (0162) at 375 and 1440 with axe: Not yet turns into Good to go, the crew cannot start an
// unconfirmed job, "nobody is here" is a To-do, and a client who asks for a taken day gets the nearest free ones.
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const today = `(now() at time zone 'America/Toronto')::date`;
test('a job is ready before it starts, and a taken day offers free ones', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  const tag = unique('js'), email = `${tag}@example.test`;
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas, contact_name)
    values ('${tag}', 'Crew ${tag}', '${tag}-crew@example.test', '+14165550170', 'active', '{gutter-cleaning}', '{oakville}', 'Sam Crew') returning id`).split('\n')[0]!;
  sql(`insert into app.sub_document (fleet_id, kind, file_key, status, expires_on) select '${crew}', k, 'sub-docs/x/' || k || '.pdf', 'approved', current_date + 90 from unnest(array['insurance', 'wsib']) k`);
  const quote = sql(`insert into public.cleanguys_quotes (customer_email, customer_name, number, status, total_cents, deposit_cents) values ('${email}', 'Cleo Client', 'Q-${tag.slice(-8)}', 'accepted', 113000, 28250) returning id`).split('\n')[0]!;
  const job = (n: number, more: string) => sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, customer_id, fleet_id, scheduled_date, scheduled_time_start, scheduled_time_end, quote_id)
    values ('CG-J-R${n}${tag.slice(-6)}', '${email}', '{"line1":"${n} Oak St","city":"Oakville"}', 'gutter_cleaning', 'scheduled', 1000, app.customer_for('${email}', 'Cleo Client', '+14165550161'), '${crew}', ${more}) returning id`).split('\n')[0]!;
  const a = job(1, `${today}, '23:00', '23:30', '${quote}'`), b = job(2, `${today} + 9, '09:00', '11:00', null`);

  await signInAs(page, 'dispatch', '/staff/check-ins');
  const row = page.getByTestId('starts').getByRole('listitem').filter({ hasText: `CG-J-R1${tag.slice(-6)}` });
  await expect(row).toContainText('Not yet: Agreement signed, Deposit paid');
  await expectAccessible(page, 'check-ins');
  await noOverflow(page);
  await row.getByRole('link').click();
  const ready = page.getByRole('region', { name: 'Ready to start' });
  await expect(ready).toContainText('2 things are left before this job.');
  await expectAccessible(page, 'a job that is not ready');

  const token = `e2e${tag.replace(/[^a-z0-9]/g, '')}${'y'.repeat(40)}`.slice(0, 48);
  sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${sha(token)}', '${crew}', now() + interval '1 day')`);
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const sub = await ctx.newPage();
  await ctx.addCookies([{ name: 'cg_sub', value: token, url: baseURL! }]);
  await sub.goto(`/subcontractor/jobs/${a}`);
  const list = sub.getByRole('region', { name: 'Ready to start' });
  await expect(list).toContainText('Waiting for Dispatch');
  await expect(list).not.toContainText(/deposit/i);
  await sub.getByRole('button', { name: 'Start the job' }).click();
  await expect(sub.getByText('The client has not confirmed this booking yet. Call Dispatch before you start.')).toBeVisible();
  await expectAccessible(sub, 'the crew job page');
  await noOverflow(sub);
  sql(`update public.cleanguys_quotes set signed_at = now(), deposit_paid_at = now() where id = '${quote}'`);
  await sub.reload();
  await expect(list).toContainText('Good to go');
  await page.reload();
  await expect(ready).toContainText('Good to go');

  // the crew writes that nobody is there
  sql(`update public.cleanguys_jobs set scheduled_time_start = null, scheduled_time_end = null where id = '${a}'`);
  sql(`insert into public.cleanguys_messages (job_id, sender_type, sender_email, message, created_at) values ('${a}', 'fleet', '${tag}-crew@example.test', 'No one is here, the gate is locked', (${today} + time '12:00') at time zone 'America/Toronto')`);
  sql(`select app.job_start_watch((${today} + time '12:05') at time zone 'America/Toronto')`);
  await page.goto('/staff/todos');
  await expect(page.getByText(`Job CG-J-R1${tag.slice(-6)}: somebody is at the door`).first()).toBeVisible();

  // the client asks for a day the crew is off
  sql(`insert into app.crew_time_off (fleet_id, from_day, to_day) values ('${crew}', ${today} + 12, ${today} + 12)`);
  const day = sql(`select ${today} + 12`);
  const client = await ctx.newPage();
  await signInClient(client, email);
  await client.goto(`/account/jobs/${b}`);
  await client.getByText('Move the date (same price)').click();
  await client.getByLabel('New date').fill(day);
  await client.getByRole('button', { name: 'Ask for this date' }).click();
  const offer = client.getByTestId('free-instead');
  await expect(offer.getByRole('button')).toHaveCount(4);
  await expectAccessible(client, 'the free days');
  await noOverflow(client);
  await offer.getByRole('button').first().click();
  await expect(client.getByText(/Request sent/)).toBeVisible();
  expect(sql(`select count(*) from app.job_change where job_id = '${b}' and new_date <> '${day}'`)).toBe('1');
  await ctx.close();
});
