import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, lastSignInLink, signInAs, signInClient, sql, unique } from './helpers';

// The older portals (0121) used as people use them, at 375 and 1440 with axe: the client account, the older crew portal
// and the Admin pages. Sign-in and files come from tests/tools/fake-supabase.mjs.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const day = (plus: number | string) => sql(`select to_char((now() at time zone 'America/Toronto')::date + ${plus}, 'YYYY-MM-DD')`);
/** Opens a page: it answers 200, has one main heading, no serious accessibility fault and no sideways scroll. */
async function opens(page: Page, path: string, heading: string | RegExp) {
  const r = await page.goto(path);
  expect(r?.status(), path).toBe(200);
  await expect(page.locator('h1'), `one h1 on ${path}`).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  await expectAccessible(page, path);
}
/** A crew, a client and four jobs: one booked, one to finish today, one done with an open invoice, one waiting. */
function seed() {
  const tag = unique('op'); const t = tag.replace(/[^a-z0-9]/g, '').slice(-12).toUpperCase();
  const client = `${tag}@example.test`; const crew = `${tag}-crew@example.test`; const name = `Sam ${t}`; const company = `Old Crew ${t}`;
  sql(`do $$ declare f uuid; c uuid; j uuid; begin
    insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, plan, services, service_areas) values ('${tag}', '${company}', '${crew}', '+15550100', 'active', 'free', '{window-cleaning}', '{oakville}') returning id into f;
    insert into public.cleanguys_customers (name, email, phone, address, city) values ('${name}', '${client}', '+14165550123', '1 Test Lane', 'Oakville') returning id into c;
    insert into public.cleanguys_jobs (job_number, customer_id, customer_email, fleet_id, status, service_address, service_type, scheduled_date, scheduled_time_start, scheduled_time_end, quoted_amount_cad, final_amount_cad, fleet_payout_cad) values
      ('${t}-A', c, '${client}', f, 'scheduled', '{"line1":"1 Test Lane","city":"Oakville","postal":"L6H 0A1"}', 'window_cleaning', '${day(6)}', '09:00', '12:00', 300, 300, 210),
      ('${t}-B', c, '${client}', f, 'assigned', '{"line1":"2 Test Lane","city":"Oakville"}', 'gutter_cleaning', '${day(0)}', '13:00', null, 250, 250, 180),
      ('${t}-D', c, '${client}', null, 'requested', '{"line1":"4 Test Lane","city":"Oakville"}', 'pressure_washing', null, null, null, 400, null, null);
    insert into public.cleanguys_jobs (job_number, customer_id, customer_email, fleet_id, status, service_address, service_type, scheduled_date, quoted_amount_cad, final_amount_cad) values
      ('${t}-C', c, '${client}', f, 'completed', '{"line1":"3 Test Lane","city":"Oakville"}', 'window_cleaning', '${day(-2)}', 200, 200) returning id into j;
    perform app.invoice_make(jsonb_build_object('job_id', j));
  end $$`);
  const job = (k: 'A' | 'B' | 'C' | 'D') => sql(`select id from public.cleanguys_jobs where job_number = '${t}-${k}'`);
  return { t, client, crew, name, company, job, fleet: sql(`select id from public.cleanguys_fleets where owner_email = '${crew}'`) };
}

test('a client signs in by a link in their email, and a used link says what to do', async ({ page }) => {
  const s = seed();
  await opens(page, '/account/login', 'Sign in to your account');
  await expect(page.getByText(/magic link/i)).toHaveCount(0);
  const form = page.locator('#main');
  await form.getByLabel('Email address').fill(s.client);
  await form.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await expectAccessible(page, 'the link sent message');
  const link = lastSignInLink(s.client);
  await opens(page, link, 'Sign in to CleanGuys');
  await page.locator('#main').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => u.pathname === '/account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi Sam');
  await page.goto('/account/login');
  expect(new URL(page.url()).pathname, 'signed in already').toBe('/account');
  // the same link again, in another person's browser
  await page.context().clearCookies();
  await page.goto(link);
  await page.locator('#main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('This sign-in link has been used or has expired.')).toBeVisible();
  await page.getByRole('link', { name: 'Get a new sign-in link' }).click();
  await page.waitForURL((u) => u.pathname === '/account/login');
  await page.goto('/account/history');
  expect(new URL(page.url()).pathname, 'signed out').toBe('/account/login');
});

test('the client account: every page, the next visit, a change, a rating, a payment and a new request', async ({ page }) => {
  test.setTimeout(150_000);
  const s = seed();
  await signInClient(page, s.client);
  await opens(page, '/account', 'Hi Sam');
  // today's visit is the next one: its date, crew, address and steps, with one way in
  const next = page.getByTestId('next-visit');
  await expect(next).toContainText(s.company);
  await expect(next).toContainText('2 Test Lane, Oakville');
  await expect(next).toContainText('1:00');
  await expect(next.getByTestId('job-steps')).toBeAttached();
  await expect(page.getByTestId('owed')).toContainText('$200.00');
  await opens(page, '/account/history', 'History');
  await opens(page, '/account/notifications', 'Updates');
  await opens(page, '/account/guide', /.+/);

  // the booked visit: move it, add time, name who opens the door
  await page.goto('/account');
  await page.getByRole('link', { name: new RegExp(`${s.t}-A`) }).click();
  await page.waitForURL(/\/account\/jobs\//);
  await expect(page.locator('h1')).toHaveCount(1);
  await expectAccessible(page, 'a visit');
  await page.getByText('Move the date (same price)').click();
  // a Wednesday: a day off for the crew would offer its nearest free days instead (0162)
  await page.getByLabel('New date').fill(day(sql(`select 7 + (3 - extract(dow from (now() at time zone 'America/Toronto')::date + 7)::integer + 7) % 7`)));
  await page.getByRole('button', { name: 'Ask for this date' }).click();
  await expect(page.getByText('Request sent. Our dispatch team answers')).toBeVisible();
  await expect(page.getByText(/^New date .* waiting for our answer/)).toBeVisible();
  await page.getByText('Someone else lets the crew in').click();
  await page.getByLabel('Name', { exact: true }).fill('Alex Neighbour');
  await page.getByLabel('Mobile phone').fill('416 555 0144');
  await page.getByRole('button', { name: 'Save the contact' }).click();
  await expect(page.getByText('Saved. The crew sees this contact')).toBeVisible();
  // cancelling needs the tick, then it is done
  await page.getByText('Cancel the job', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Cancel the job' }).click();
  await expect(page.getByText('Tick the box to confirm')).toBeVisible();
  await page.getByLabel('I want to cancel on these terms.').check();
  await page.getByRole('button', { name: 'Cancel the job' }).click();
  await expect.poll(() => sql(`select status from public.cleanguys_jobs where id = '${s.job('A')}'`)).toBe('cancelled');
  await expect(page.getByRole('button', { name: 'Cancel the job' })).toHaveCount(0);

  // the finished visit: rate it, open the tip page, pay the invoice
  await page.goto(`/account/jobs/${s.job('C')}`);
  await expectAccessible(page, 'a finished visit');
  await page.getByLabel('Stars').selectOption('5');
  await page.getByRole('button', { name: 'Send my rating' }).click();
  await expect(page.getByText(/You gave this job 5 of 5/)).toBeVisible();
  await page.getByRole('link', { name: 'Add a tip' }).click();
  await page.waitForURL(/\/tip\//);
  await expect(page.locator('h1')).toHaveCount(1);
  await page.goto('/account');
  await page.getByTestId('owed').getByRole('link', { name: 'Pay $200.00' }).click();
  await page.waitForURL(/\/invoice\//);
  await page.getByRole('button', { name: /^Pay/ }).click();
  await page.waitForURL(/\/pay\//);
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await expect(page.getByTestId('paid')).toContainText('Paid: $200.00');
  await page.goto('/account');
  await expect(page.getByTestId('owed')).toHaveCount(0);
  await expect(page.getByTestId('documents')).toContainText('$200.00');

  // a new request
  await opens(page, '/account/request', 'Ask for a quote');
  await page.getByLabel('Service').selectOption({ label: 'Gutter Cleaning' });
  await expect(page.getByLabel('Address', { exact: true })).toHaveValue('1 Test Lane');
  await page.getByLabel('The date you prefer (optional)').fill(day(14));
  await page.getByLabel('What should we know? (optional)').fill('The side gate sticks');
  await page.getByRole('button', { name: 'Send my request' }).click();
  await expect(page.getByText('Thanks. We got your request')).toBeVisible();
  expect(sql(`select count(*) from app.quote_request where email = '${s.client}' and notes = 'The side gate sticks'`)).toBe('1');
});

test('a client changes their details, and deletes the account once nothing is booked', async ({ page }) => {
  const s = seed();
  await signInClient(page, s.client);
  await opens(page, '/account/settings', 'Settings');
  await page.getByLabel('Name', { exact: true }).fill('Sam Renamed');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect(sql(`select name from public.cleanguys_customers where email = '${s.client}'`)).toBe('Sam Renamed');
  const visit = page.getByRole('group', { name: 'Your visit' });
  await visit.getByLabel('Email').selectOption('off');
  await page.getByRole('button', { name: 'Save my choices' }).click();
  await expect(page.getByText('Saved. It counts from now on.')).toBeVisible();
  await expect(visit.getByLabel('Email')).toHaveValue('off');
  expect(sql(`select email from app.notice_choice where who = 'client:${s.client}' and kind = 'visits'`)).toBe('off');
  const del = page.getByLabel('Type DELETE to confirm');
  await del.fill('DELETE');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.locator('#main').getByRole('alert')).toContainText(/job|invoice/i);
  sql(`update public.cleanguys_jobs set status = 'paid' where customer_email = '${s.client}'; update public.cleanguys_invoices set status = 'paid', paid_at = now() where customer_email = '${s.client}'`);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.waitForURL(/account=deleted/);
  await page.goto('/account');
  expect(new URL(page.url()).pathname).toBe('/account/login');
});

test('an account sees only its own: another client\'s job is missing, an unconfirmed address and a suspended crew get nothing', async ({ page }) => {
  const a = seed(); const b = seed();
  await signInClient(page, a.client);
  expect((await page.goto(`/account/jobs/${b.job('A')}`))?.status()).toBe(404);
  await page.goto('/fleet');
  expect(new URL(page.url()).pathname, 'a client is not a crew').toBe('/account');
  await page.context().clearCookies();
  await signInClient(page, a.crew);
  expect((await page.goto(`/fleet/jobs/${b.job('A')}`))?.status()).toBe(404);
  sql(`update public.cleanguys_fleets set status = 'suspended' where id = '${a.fleet}'`);
  await page.goto('/fleet');
  expect(new URL(page.url()).pathname, 'a suspended crew').toBe('/account');
});

test('a crew signs in, does today\'s job with photos and hours, writes to the office and sees its payout', async ({ page }) => {
  test.setTimeout(120_000);
  const s = seed();
  await opens(page, '/fleet/login', 'Crew sign-in');
  await page.locator('#main').getByLabel('Email address').fill(s.crew);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(lastSignInLink(s.crew));
  await page.locator('#main').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => u.pathname === '/fleet');
  await opens(page, '/fleet', 'Your work today');
  await expect(page.getByTestId('crew-next')).toContainText('1 Test Lane');
  await opens(page, '/fleet/jobs', 'Jobs');
  await expect(page.getByTestId('crew-jobs').getByRole('listitem')).toHaveCount(3);
  await page.getByRole('link', { name: 'In progress' }).click();
  await expect(page.getByText('No jobs here.')).toBeVisible();

  await page.goto('/fleet');
  await page.getByTestId('crew-today').getByRole('link').click();
  await page.waitForURL(/\/fleet\/jobs\//);
  await expect(page.locator('h1')).toHaveCount(1);
  await expectAccessible(page, 'a crew job');
  await expect(page.locator('#main')).toContainText('$180.00');
  // the client's price is not the crew's to see
  await expect(page.locator('#main')).not.toContainText('$250');
  const step = page.getByTestId('crew-step');
  await step.getByRole('button', { name: 'I am on my way' }).click();
  await expect(step).toContainText('Add a before photo');
  const photo = async (kind: 'before' | 'after') => {
    await page.getByTestId(`${kind}-photos-input`).setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('img', { name: new RegExp(`^${kind} the work`, 'i') })).toBeVisible();
  };
  await photo('before');
  await step.getByRole('button', { name: 'Start the job' }).click();
  await expect(step).toContainText('Add an after photo');
  await expect(page.getByText(/^Started .* still working/)).toBeVisible();
  await page.getByLabel('Write to the office').fill('One gutter is loose');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('crew-messages')).toContainText('One gutter is loose');
  await photo('after');
  await step.getByRole('button', { name: 'The job is done' }).click();
  await expect(step).toHaveCount(0);
  await expect(page.getByText(/^Started .* min/)).toBeVisible();
  expect(sql(`select payout_cents || ' ' || status from app.sub_payout where job_id = '${s.job('B')}'`)).toBe('18000 waiting');

  await opens(page, '/fleet/earnings', 'Earnings');
  await expect(page.getByTestId('crew-earnings').getByRole('listitem').filter({ hasText: `${s.t}-B` })).toContainText('Finance checks it');
  await opens(page, '/fleet/account', 'Your company');
  await expect(page.getByLabel('Window Cleaning')).toBeChecked();
  await page.getByLabel('Gutter Cleaning').check();
  await page.getByLabel('North York').check();
  await page.getByLabel(/^Logo/).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByRole('img', { name: /logo$/ }).last()).toBeVisible();
  expect(sql(`select services::text || service_areas::text from public.cleanguys_fleets where id = '${s.fleet}'`)).toBe('{gutter-cleaning,window-cleaning}{north-york,oakville}');
});

test('the Admin pages: every page opens, and a job, an invoice, a crew, an application and a service are changed', async ({ page }) => {
  test.setTimeout(180_000);
  const s = seed();
  await signInAs(page, 'admin', '/admin');
  await opens(page, '/admin', 'Dashboard');
  await expect(page.getByTestId('desk-upcoming')).toBeVisible();
  // a new job starts as a quote
  await page.goto('/admin/jobs/new');
  await expect(page).toHaveURL(/\/staff\/quotes$/);
  await opens(page, '/admin/jobs', 'Jobs');
  await page.getByLabel('Find a job').fill(s.name);
  await page.locator('#main').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByTestId('desk-jobs').getByRole('listitem')).toHaveCount(4);
  await page.locator('#main').getByRole('link', { name: 'Invoiced', exact: true }).click();
  await expect(page.getByTestId('desk-jobs').getByRole('listitem')).toHaveCount(1);

  await opens(page, `/admin/jobs/${s.job('D')}`, `Job ${s.t}-D`);
  await page.locator('#main select[name=status]').selectOption('assigned');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Choose the crew first.')).toBeVisible();
  await page.locator('#main select[name=fleet_id]').selectOption({ label: s.company });
  await page.getByLabel(/^Staff notes/).fill('Ladder needed');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.locator('#main select[name=status]')).toHaveValue('assigned');
  await expect(page.getByLabel(/^Staff notes/)).toHaveValue('Ladder needed');
  await page.getByLabel('Write to the crew').fill('Park on the street');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('desk-messages')).toContainText('Park on the street');
  // the crew's steps are put right on the job, with a reason (0272)
  await page.goto(`/staff/jobs/${s.job('D')}`);
  await page.getByText('Put a step right', { exact: true }).click();
  await page.getByLabel('What to change').selectOption('completed');
  await page.locator('#steps').getByLabel('Why').fill('The crew forgot to press it');
  await page.getByRole('button', { name: 'Save the step' }).click();
  await expect(page.getByText('The job is done now. Nobody was told.')).toBeVisible();
  await opens(page, `/admin/jobs/${s.job('D')}`, `Job ${s.t}-D`);
  await page.getByRole('button', { name: 'Make the invoice' }).click();
  await expect(page.getByText(/^Open invoice/)).toBeVisible();

  await opens(page, '/admin/customers', 'Clients');
  await page.getByLabel('Find a client').fill(s.client);
  await page.locator('#main').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByTestId('desk-customers').getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: `See the jobs: ${s.name}` }).click();
  await expect(page.getByTestId('desk-jobs').getByRole('listitem')).toHaveCount(4);

  await opens(page, '/admin/invoices', 'Invoices');
  const invoice = page.getByTestId('desk-invoices').getByRole('listitem').filter({ hasText: `${s.t}-D` });
  await invoice.getByRole('button', { name: 'Cancel the invoice' }).click();
  await expect(invoice).toContainText('cancelled');
  await expect(invoice.getByRole('button')).toHaveCount(0);
  await opens(page, '/admin/financials', 'Money');

  // crews: answer two applications, change a fee, suspend with a reason
  const yes = `Yes ${s.t}`; const nope = `No ${s.t}`;
  sql(`insert into public.cleanguys_fleets (slug, name, owner_email, status, plan, applied_at) values ('y-${s.t}', '${yes}', 'y-${s.t}@example.test', 'applied', 'free', now()), ('n-${s.t}', '${nope}', 'n-${s.t}@example.test', 'applied', 'free', now())`);
  await opens(page, '/admin/fleets', 'Crews');
  const asks = page.getByTestId('desk-applications').getByRole('listitem');
  await asks.filter({ hasText: yes }).getByRole('button', { name: 'Approve' }).click();
  await expect(asks.filter({ hasText: yes })).toHaveCount(0);
  await asks.filter({ hasText: nope }).getByRole('button', { name: 'Decline' }).click();
  await expect(asks.filter({ hasText: nope }).getByRole('alert')).toContainText(/reason/i);
  await asks.filter({ hasText: nope }).getByLabel('Reason the applicant reads').fill('We have enough crews there');
  await asks.filter({ hasText: nope }).getByRole('button', { name: 'Decline' }).click();
  await expect(asks.filter({ hasText: nope })).toHaveCount(0);
  expect(sql(`select string_agg(status, ',' order by name) from public.cleanguys_fleets where name in ('${yes}', '${nope}')`)).toBe('declined,onboarding');
  const crew = page.getByTestId('desk-crews').getByRole('listitem').filter({ hasText: s.company });
  await crew.getByText('Change the fee or the status').click();
  await crew.getByLabel('Our fee (percent)').fill('12');
  await crew.getByRole('button', { name: 'Save the fee' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await crew.getByLabel('Reason the company reads').fill('Insurance ended');
  await crew.getByRole('button', { name: 'Suspend' }).click();
  await expect(crew).toContainText('Reason: Insurance ended');
  expect(sql(`select platform_fee_pct || ' ' || status from public.cleanguys_fleets where id = '${s.fleet}'`)).toBe('12 suspended');

  await opens(page, '/admin/services', 'Services');
  const service = page.getByTestId('desk-services').getByRole('listitem').filter({ hasText: 'Junk Removal' });
  await service.getByText('Edit').click();
  await service.getByLabel(/^From price/).fill('a lot');
  await service.getByRole('button', { name: 'Save' }).click();
  await expect(service.getByRole('alert')).toContainText('Write the price in dollars');
  await service.getByLabel(/^From price/).fill('175');
  await service.getByLabel(/^Unit/).fill('per load');
  await service.getByRole('button', { name: 'Save' }).click();
  await expect(service).toContainText('From $175.00 per load');
});
