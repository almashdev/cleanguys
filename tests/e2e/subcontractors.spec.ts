import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, lastSignInLink, signInAs, sql, unique } from './helpers';

// Subcontractors (0037) and partner sites (0038), end to end at 375 and 1440 with axe.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const today = () => sql(`select to_char((now() at time zone 'America/Toronto')::date, 'YYYY-MM-DD')`);
/** A company signed in to its portal on this page's site: a session row and its cookie (sign-in by link is tested below). */
async function signInCompany(page: Page, fleetId: string, base: string) {
  const token = `e2e${unique('t').replace(/[^a-z0-9]/g, '')}${'x'.repeat(30)}`.slice(0, 48);
  sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${sha(token)}', '${fleetId}', now() + interval '1 day')`);
  await page.context().addCookies([{ name: 'cg_sub', value: token, url: base }]);
}
/** Every onboarding step done the way the portal records each one (documents approved, payouts ready, signed). */
function finishOnboarding(id: string) {
  sql(`do $$ begin
    insert into app.sub_document (fleet_id, kind, file_key, expires_on, status) values ('${id}', 'insurance', 'sub-docs/${id}/i.pdf', current_date + 200, 'approved'), ('${id}', 'wsib', 'sub-docs/${id}/w.pdf', current_date + 200, 'approved');
    perform public.server('kit_connect_account_sync', jsonb_build_object('p', jsonb_build_object('account_id', 'acct_' || left(replace('${id}', '-', ''), 12), 'party_id', '${id}', 'payouts_enabled', true)));
    update public.cleanguys_fleets set agreement_signed_at = now(), legal_name = coalesce(legal_name, name || ' Inc.'), address = coalesce(address, '1 Test Road'), city = coalesce(city, 'Oakville') where id = '${id}';
    perform app.sub_refresh('${id}');
  end $$`);
}

test('a company applies, is approved, signs in, takes an offer, finishes the job with photos and is paid', async ({ page, browser, baseURL }) => {
  test.setTimeout(150_000);
  const tag = unique('crew');
  const email = `${tag}@example.test`;
  const company = `Crew ${tag.split('-')[1]}`;

  // the public page and the application
  await page.goto('/become-a-subcontractor');
  await expectAccessible(page, 'become a subcontractor');
  const form = page.getByTestId('sub-apply');
  await form.getByLabel('Company name').fill(company);
  await form.getByLabel('Your name').fill('Pat Tester');
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Phone').fill('416 555 0150');
  await form.getByLabel('Gutter Cleaning').check();
  await form.getByLabel('Oakville').check();
  await form.getByRole('button', { name: 'Send my application' }).click();
  await expect(page.getByText(/We got your application/)).toBeVisible();
  const id = sql(`select id from public.cleanguys_fleets where owner_email = '${email}'`);

  // Dispatch approve it
  const dCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const dispatch = await dCtx.newPage();
  await signInAs(dispatch, 'dispatch', `/staff/subcontractors/${id}`);
  await expectAccessible(dispatch, 'a subcontractor application');
  await dispatch.getByRole('button', { name: 'Approve to onboard' }).click();
  // the answer card closes once the application is answered
  await expect(dispatch.getByRole('button', { name: 'Approve to onboard' })).toHaveCount(0);
  await expect.poll(() => sql(`select status from public.cleanguys_fleets where id = '${id}'`)).toBe('onboarding');

  // the company signs in by its email link and fills its details
  await page.goto('/subcontractor/sign-in');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText(/a sign-in link is on its way/)).toBeVisible();
  await page.goto(lastSignInLink(email));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => u.pathname === '/subcontractor');
  await expect(page.getByTestId('steps-card').getByRole('link', { name: 'Do it now' })).toBeVisible();
  await expectAccessible(page, 'the subcontractor home');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/crew-home-${page.viewportSize()!.width}.png`, fullPage: true });
  await page.goto('/subcontractor/onboarding');
  await page.getByLabel('Legal business name').fill(`${company} Inc.`);
  await page.getByLabel('Business address').fill('1 Test Road');
  await page.getByLabel('City').fill('Oakville');
  await page.getByRole('button', { name: 'Save the details' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.getByTestId('insurance-file-input').setInputFiles({ name: 'insurance.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('Expires on').first().fill(sql(`select to_char(current_date + 200, 'YYYY-MM-DD')`));
  // the file is with us first: pressed while it is still on its way, the form saves later by itself and says so
  await expect(page.getByTestId('insurance-file').locator('[data-state="done"]')).toBeVisible();
  await page.getByRole('button', { name: 'Upload the insurance proof' }).click();
  await expect(page.getByText('Uploaded. Dispatch checks it within one business day.')).toBeVisible();
  await expectAccessible(page, 'onboarding');
  expect(sql(`select count(*) from app.sub_document where fleet_id = '${id}' and status = 'waiting'`)).toBe('1');
  sql(`delete from app.sub_document where fleet_id = '${id}'`);
  finishOnboarding(id);
  expect(sql(`select status from public.cleanguys_fleets where id = '${id}'`)).toBe('active');
  // the company works every day (the job is today, whatever day that is)
  sql(`insert into app.crew_hours (fleet_id, weekday, starts, ends) select '${id}', d, '06:00', '21:00' from generate_series(0, 6) d`);

  // a booked job for today in Oakville: Dispatch offer it to every matching company
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, preferred_date, customer_id)
    values ('CG-J-E${tag.split('-')[1]}', '${tag}-client@example.test', '{"line1":"9 Elm St","city":"Oakville"}', 'gutter_cleaning', 'quote_accepted', 565, (now() at time zone 'America/Toronto')::date,
    app.customer_for('${tag}-client@example.test', 'Cleo Client', '+14165550160')) returning id`).split('\n')[0]!;
  await dispatch.goto(`/staff/jobs/${job}`);
  await dispatch.getByRole('button', { name: 'Offer to every matching company' }).click();
  await expect(dispatch.getByText('Offered to every matching company. The first to accept takes it.')).toBeVisible();
  await expectAccessible(dispatch, 'a job with its offers');

  // the company accepts and runs the day
  await page.goto('/subcontractor');
  await page.getByTestId('sub-offers').getByRole('link').first().click();
  await expect(page.getByText('The full address and the client\'s first name show once you accept.')).toBeVisible();
  await page.getByRole('button', { name: 'Accept the job' }).click();
  await expect(page.getByText('9 Elm St, Oakville')).toBeVisible();
  await page.getByRole('button', { name: 'On my way' }).click();
  await expect(page.getByRole('button', { name: 'Start the job' })).toBeVisible();
  await page.getByRole('button', { name: 'Start the job' }).click();
  await expect(page.getByRole('button', { name: 'Job done' })).toBeVisible();
  await page.getByRole('button', { name: 'Clock in' }).click();
  await expect(page.getByText('Clocked in.')).toBeVisible();
  await page.getByLabel('Note for Dispatch').fill('Side gate was locked, the client opened it');
  await page.getByRole('button', { name: 'Send the note' }).click();
  await expect(page.getByText('Note sent to Dispatch.')).toBeVisible();
  await page.getByRole('button', { name: 'Clock out' }).click();
  await expect(page.getByText('Clocked out.')).toBeVisible();
  await page.getByRole('button', { name: 'Job done' }).click();
  await expect(page.getByText('Add at least one before photo first.')).toBeVisible();
  await page.getByTestId('before-photos-input').setInputFiles({ name: 'before.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('before photo 1')).toBeVisible();
  await page.getByTestId('after-photos-input').setInputFiles({ name: 'after.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('after photo 2')).toBeVisible();
  for (const box of await page.locator('input[name="ticked"]').all()) await box.check();
  await page.getByRole('button', { name: 'Save the checklist' }).click();
  await expect(page.getByText('Checklist saved.')).toBeVisible();
  await expectAccessible(page, 'the job day');
  await page.getByRole('button', { name: 'Job done' }).click();
  await expect(page.getByRole('button', { name: 'Job done' })).toHaveCount(0);
  await expect.poll(() => sql(`select status from public.cleanguys_jobs where id = '${job}'`)).toBe('completed');
  expect(sql(`select count(*) from app.notification_outbox where template = 'client_job_completed' and to_address = '${tag}-client@example.test'`)).toBe('1');

  // Finance approve the payout: the price before tax less the margin
  const fCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const finance = await fCtx.newPage();
  await signInAs(finance, 'finance', '/staff/payouts');
  const row = finance.getByTestId('payouts-waiting').getByRole('listitem').filter({ hasText: company });
  await expect(row).toContainText('$350.00');
  await expectAccessible(finance, 'Payouts');
  await row.getByRole('button', { name: 'Approve $350.00' }).click();
  await expect(finance.getByTestId('payouts-waiting').getByRole('listitem').filter({ hasText: company })).toHaveCount(0);
  await page.goto('/subcontractor/earnings');
  await expect(page.getByTestId('sub-earnings')).toContainText('approved');
  await expectAccessible(page, 'earnings');
  expect(baseURL).toBeTruthy();
  await Promise.all([dCtx.close(), fCtx.close()]);
});

test('a partner site in the company\'s brand: request, quote, sign and pay on its own host, never CleanGuys', async ({ page, browser, baseURL }) => {
  test.setTimeout(150_000);
  const tag = unique('acme').replace(/[^a-z0-9-]/g, '');
  const port = new URL(baseURL!).port;
  const host = `${tag}.wl.test`;
  const origin = `http://${host}${port ? `:${port}` : ''}`;
  const email = `${tag}@example.test`;
  sql(`update app.settings set value = '"wl.test"' where key = 'wl_root_domain'`);
  sql(`update app.service set wl_floor_cents = 15000 where slug = 'gutter-cleaning'`);
  const id = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, contact_name, legal_name, services, service_areas, status, platform_fee_pct)
    values ('${tag}', 'Acme ${tag.slice(-4)}', '${email}', '+14165550170', 'Ari Acme', 'Acme Inc.', '{gutter-cleaning}', '{oakville}', 'onboarding', 0) returning id`).split('\n')[0]!;
  finishOnboarding(id);

  // the company builds its site in its portal and puts it live
  await signInCompany(page, id, baseURL!);
  await page.goto('/subcontractor/site');
  await page.getByLabel('Name clients know you by').fill(`Acme ${tag.slice(-4)}`);
  await page.getByLabel(/Site name/).fill(tag);
  await page.getByLabel('Email clients write to').fill(`hello@${tag}.example.test`);
  await page.getByLabel('Gutter Cleaning from ($)').fill('180');
  await page.getByRole('button', { name: 'Save the site' }).click();
  await expect(page.getByText('Your site is saved.')).toBeVisible();
  await expectAccessible(page, 'my site');
  await page.getByRole('button', { name: 'Put the site live' }).click();
  await expect(page.getByText(/Live at/)).toBeVisible();

  // a visitor on the partner host: the company's brand only
  const ctx = await browser.newContext({ viewport: page.viewportSize()!, baseURL: origin });
  const client = await ctx.newPage();
  const home = await client.goto('/');
  expect(home?.status()).toBe(200);
  await expect(client.getByRole('heading', { level: 1 })).toHaveText(`Acme ${tag.slice(-4)}`);
  await expect(client.getByTestId('wl-services')).toContainText('From $180.00');
  // on Free the one line at the foot names CleanGuys, nothing else does
  const noBrand = async (where: string) => expect((await client.content()).replace(/<script[\s\S]*?<\/script>/g, '').replace('Powered by <strong>CleanGuys</strong>', ''), where).not.toMatch(/clean\s*guys|almash/i);
  await noBrand('partner home');
  await expectAccessible(client, 'partner home');
  await expect(client.getByText('Powered by CleanGuys')).toBeVisible();
  expect((await client.goto('/staff'))?.status()).toBe(404);
  expect((await client.goto('/about'))?.status()).toBe(404);
  expect((await client.goto('/account/almash/start'))?.status(), 'the Almash login is never on a partner site').toBe(404);
  await noBrand('partner 404');
  const robots = await (await client.goto('/robots.txt'))!.text();
  expect(robots).toContain(`Sitemap: https://${host}/sitemap.xml`);
  await client.goto('/quote');
  await client.getByLabel('Service').selectOption('gutter-cleaning');
  await client.getByLabel('Your name').fill('Tess Client');
  await client.getByLabel('Email').fill(`${tag}-tess@example.test`);
  await client.getByLabel('Property address').fill('4 Oak Ave');
  await client.getByLabel('City').fill('Oakville');
  await expectAccessible(client, 'partner quote form');
  await client.getByRole('button', { name: 'Send my request' }).click();
  await expect(client.getByText(/We got your request R-/)).toBeVisible();
  await noBrand('partner quote form');
  expect(sql(`select site_id from app.notification_outbox where template = 'client_request_received' and to_address = '${tag}-tess@example.test'`)).toBe(id);

  // the company quotes it from its portal
  const lead = sql(`select id from app.sub_lead where email = '${tag}-tess@example.test'`);
  await page.goto(`/subcontractor/site/leads/${lead}`);
  await page.getByLabel('Line 1 price each ($)').fill('400');
  await page.getByRole('button', { name: 'Send the quote' }).click();
  await expect(page.getByText(/Total with HST \$452\.00/)).toBeVisible();
  const token = sql(`select view_token from public.cleanguys_quotes where customer_email = '${tag}-tess@example.test'`);

  // the client books it on the partner host; the same link on CleanGuys' own site is not found
  expect((await page.request.get(`/q/${token}`)).status()).toBe(404);
  await client.goto(`/q/${token}`);
  await expect(client.getByTestId('quote-total')).toHaveText('$452.00');
  await noBrand('partner quote page');
  await expectAccessible(client, 'partner quote page');
  await client.getByLabel('The date you would like us to come').fill(sql(`select to_char((now() at time zone 'America/Toronto')::date + 6, 'YYYY-MM-DD')`));
  await client.getByLabel(/I accept the service terms/).check();
  await client.getByRole('button', { name: 'Continue to the agreement' }).click();
  await client.waitForURL(/\/sign\//);
  await expect(client.getByTestId('agreement')).toContainText(`Acme ${tag.slice(-4)} will carry out Gutter Cleaning`);
  await noBrand('partner agreement');
  await client.getByLabel('Type your full name to sign').fill('Tess Client');
  await client.getByLabel(/I agree to sign this document electronically/).check();
  await client.getByRole('button', { name: 'Sign the agreement' }).click();
  await client.waitForURL(/\/q\/.*signed=1/);
  await expect(client.getByTestId('quote-booked')).toBeVisible();
  await noBrand('partner booked');

  // the job is the company's at once, and every client email is marked with its site
  const job = sql(`select job_id from public.cleanguys_quotes where view_token = '${token}'`);
  expect(sql(`select (fleet_id = site_id)::text || ':' || status from public.cleanguys_jobs where id = '${job}'`)).toBe('true:scheduled');
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${tag}-tess@example.test' and template like 'client\\_%' and site_id is distinct from '${id}'`)).toBe('0');
  await page.goto('/subcontractor/jobs');
  await expect(page.getByTestId('sub-schedule')).toContainText('from your site');
  expect(today()).toMatch(/^\d{4}-/);

  // the free address was live from the first click. An own domain needs the company's own TXT record, then Pro
  const own = `own-${tag}.example.test`;
  const allowed = async () => (await page.request.get(`/internal/tls-allowed?domain=${own}`)).status();
  await page.goto('/subcontractor/site');
  await expect(page.getByTestId('free-address')).toContainText(`https://${host}`);
  await page.getByLabel('Your domain').fill(own);
  await page.getByRole('button', { name: 'Add a domain' }).click();
  const record = page.getByTestId('domain-record');
  await expect(record).toContainText(`_cleanguys.${own}`);
  await expect(record).toContainText(sql(`select domain_token from app.sub_site where fleet_id = '${id}'`));
  await expect(record).toContainText('sites.wl.test');
  await expectAccessible(page, 'own domain records');
  await page.getByRole('button', { name: 'Check my domain' }).click();
  await expect(page.getByText(/We do not see your TXT record yet/)).toBeVisible();
  expect(await allowed()).toBe(404);
  sql(`update app.sub_site set domain_verified_at = now() where fleet_id = '${id}'`);   // the DNS lookup itself is unit-tested
  await page.reload();
  await expect(page.getByTestId('domain-state')).toBeVisible();
  expect(await allowed(), 'proven, but on Free').toBe(404);

  // Pro: paid on our own pay page, then the domain opens and the badge goes
  await expectAccessible(page, 'the plans');
  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await page.waitForURL(/\/pay\//);
  await expectAccessible(page, 'pay for Pro');
  await expect(page.getByTestId('plan-terms')).toBeVisible();
  await page.getByRole('button', { name: 'Pay $15.00' }).click();
  await expect.poll(() => sql(`select status from app.plan_subscription where subject = '${id}'`)).toBe('active');
  await page.goto('/subcontractor/site');
  await expect(page.getByTestId('plan-picker')).toContainText('Pro renews on');
  await expect(page.getByTestId('domain-state')).toContainText(own);
  expect(await allowed()).toBe(200);
  expect(sql(`select count(*) from app.notification_outbox where template = 'subcontractor_plan_on' and to_address = '${email}'`)).toBe('1');
  await client.goto(`${origin}/quote`);
  expect((await client.content()).replace(/<script[\s\S]*?<\/script>/g, ''), 'no badge on Pro').not.toMatch(/clean\s*guys|almash/i);

  // stopping keeps the month that was paid for
  await page.getByText('Go back to Free').click();
  await page.getByRole('button', { name: 'Stop Pro' }).click();
  await expect(page.getByTestId('plan-picker')).toContainText('Pro ends on');
  expect(await allowed()).toBe(200);
  await ctx.close();
});

test('an Admin makes a code for an app store reviewer, it opens the made-up company, and Stop ends it (REQ-120)', async ({ page, request }) => {
  await signInAs(page, 'admin', '/admin/fleets');
  await page.getByRole('button', { name: 'Make a code' }).click();
  const said = page.getByText(/The code is [A-Z0-9-]{14}\./); await expect(said).toBeVisible();
  const code = /[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(await said.innerText())![0];
  const r = await request.post('/api/m/v1/auth/crew/code', { data: { code } }); expect(r.ok()).toBe(true);
  const headers = { authorization: `Bearer ${(await r.json()).data.token}` };
  expect((await (await request.get('/api/m/v1/crew/dashboard', { headers })).json()).data.company.name).toBe('Example Exterior (demo)');
  await page.reload(); await expect(page.getByTestId('desk-demo-codes')).toContainText('last used');
  await page.getByTestId('desk-demo-codes').getByRole('button', { name: 'Stop' }).first().click();
  await expect.poll(async () => (await request.get('/api/m/v1/crew/dashboard', { headers })).status()).toBe(401);
});
