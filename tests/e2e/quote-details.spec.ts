import { expect, test } from '@playwright/test';
import { expectAccessible, keepRates, signInAs, sql, unique } from './helpers';
import { nextStep, picture } from './quote-form';

// Every test here sets its own prices, from none at all, and the ones the site is delivered with come back after it. Windows, gutters and snow
// have set prices since REQ-148; before, the tests that want no price only passed when another file had deleted them first.
let giveBack = () => {};
test.beforeEach(() => { giveBack = keepRates(); sql('delete from app.quote_rate'); });
test.afterEach(() => giveBack());

// REQ-068: several services, answers, photos, a gate code and the instant price range on the quote form.
test('several services, answers, photos and a gate code each reach the right people only', async ({ page, browser }) => {
  const tag = unique('multi'); const email = `${tag}@example.test`; const code = `Gate ${tag.split('-')[1]}`;
  await page.goto('/quote');
  await expect(page.getByRole('heading', { name: 'Get Your Free Estimate' })).toHaveCount(1);
  const pic = await picture(page);
  await page.getByRole('checkbox', { name: /^Window Cleaning/ }).check();
  await page.getByRole('checkbox', { name: /^Gutter Cleaning/ }).check();
  await expectAccessible(page, 'quote form, work');
  await nextStep(page, 'Property');
  // only what these services need is asked
  const storeys = page.getByRole('group', { name: /Storeys/ });
  await expect(storeys).toBeVisible();
  await expect(page.getByRole('group', { name: /Size of the yard/ })).toHaveCount(0);
  await storeys.getByLabel('2', { exact: true }).check();
  await page.getByLabel('1,500 to 2,500 sq ft').check();
  await page.locator('#address').fill('7 Test Lane');
  await page.locator('#city').fill('Ajax');
  await page.locator('#accessNotes').fill(code);
  // no rates are set, so no price of any kind is shown
  await page.waitForTimeout(600);
  await expect(page.getByTestId('quote-estimate')).toHaveCount(0);
  await expect(page.getByTestId('quote-estimate-ask')).toHaveCount(0);

  // a refresh keeps what was typed, on this device only, and never the gate code
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(code);
  await page.reload();
  await expect(page.locator('#address')).toBeVisible();
  await expect(page.locator('#address')).toHaveValue('7 Test Lane');
  await expect(page.getByLabel('1,500 to 2,500 sq ft')).toBeChecked();
  await expect(page.locator('#accessNotes')).toHaveValue('');
  await page.locator('#accessNotes').fill(code);

  // photos: a file that is not a picture is named, the good ones are shown, and one is taken off again
  await page.getByTestId('quote-photo-input').setInputFiles([{ name: 'house.png', mimeType: 'image/png', buffer: pic }, { name: 'notes.heic', mimeType: 'image/heic', buffer: Buffer.from('not a picture') }, { name: 'roof.png', mimeType: 'image/png', buffer: pic }]);
  await expect(page.getByRole('alert').filter({ hasText: 'notes.heic' })).toContainText('could not be read');
  await expect(page.getByAltText('Photo 2')).toBeVisible();
  await expectAccessible(page, 'quote form, property');
  await page.getByRole('button', { name: 'Remove photo 2' }).click();
  await nextStep(page, 'Contact');
  await page.locator('#name').fill('Mia Multi');
  await page.locator('#email').fill(email);
  await expectAccessible(page, 'quote form, contact');
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toContainText('We got your request');
  await expect(page.getByTestId('quote-photos')).toHaveText('Your photo is added.');
  expect(await page.evaluate(() => localStorage.getItem('cg_quote_draft'))).toBeNull();

  // the client's private page: all of it but the code itself, and one more photo
  await page.getByRole('link', { name: 'See your request' }).click();
  await expect(page.getByText('Saved for the crew only')).toBeVisible();
  await expect(page.locator('main dl')).toContainText('Gutter Cleaning');
  const shown = page.getByAltText('Your photo 1');
  // made smaller in the browser before it was sent
  await expect.poll(() => shown.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2000);
  await page.getByTestId('request-photo-input').setInputFiles({ name: 'more.png', mimeType: 'image/png', buffer: pic });
  await expect(page.getByAltText('Your photo 2')).toBeVisible();
  await expectAccessible(page, 'my request');
  expect(await page.content()).not.toContain(code);
  const token = page.url().split('/').pop()!;
  expect((await page.request.get(`/my-request/${token}/photo/9`)).status()).toBe(404);
  expect((await page.request.get('/my-request/00000000-0000-4000-8000-000000000000/photo/1')).status()).toBe(404);
  // the file itself is for staff: a visitor is refused
  expect((await page.request.get(`/staff/files/${sql(`select photo_keys[1] from app.quote_request where email = '${email}'`)}`)).status()).toBe(401);
  expect(sql(`select count(*) from app.notification_outbox o where to_jsonb(o)::text like '%${code}%'`)).toBe('0');

  // staff: both services, the answers, the photos, and only the fact that there are access notes
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const staff = await ctx.newPage();
  await signInAs(staff, 'sales', `/staff/leads/${sql(`select id from app.lead where email = '${email}'`)}`);
  const bits = staff.getByTestId('request-bits');
  await expect(bits).toContainText('Window Cleaning');
  await expect(bits).toContainText('1,500 to 2,500 sq ft');
  await expect(bits).toContainText('Only the crew with the job sees them.');
  await staff.getByAltText('Client photo 1').scrollIntoViewIfNeeded();
  await expect.poll(() => staff.getByAltText('Client photo 1').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2000);
  expect(await staff.content()).not.toContain(code);
  await expectAccessible(staff, 'a lead with photos');
  await staff.getByRole('button', { name: 'Take this lead' }).click();
  await staff.getByRole('button', { name: 'Build the quote' }).click();
  await staff.waitForURL(/\/staff\/quotes\//);
  await expect(staff.getByLabel('Line 1 work')).toHaveValue('Window Cleaning');
  await expect(staff.getByLabel('Line 2 work')).toHaveValue('Gutter Cleaning');
  await staff.getByLabel('Line 1 price each').fill('200');
  await staff.getByLabel('Line 2 price each').fill('150');
  await staff.getByRole('button', { name: 'Save the quote' }).click();
  await expect(staff.getByText('Saved. The totals are worked out again.')).toBeVisible();
  expect(sql(`select app.services_of(id, service_type) from public.cleanguys_quotes where customer_email = '${email}'`)).toBe('Window Cleaning and Gutter Cleaning');
  await expectAccessible(staff, 'the quote builder with a request');
  await ctx.close();
});

test('an Admin sets rates and the form shows a range, which stays on the request', async ({ page, browser }) => {
  const email = `${unique('range')}@example.test`;
  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const admin = await ctx.newPage();
  try {
    await signInAs(admin, 'admin', '/admin/services');
    const row = admin.getByTestId('rate-window-cleaning');
    await expect(row).toContainText('Not shown');
    await row.getByLabel('Starting price ($)').fill('lots');
    await row.getByLabel('Spread (%)').fill('15');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(row.getByRole('alert')).toContainText('starting price in dollars');
    await row.getByLabel('Starting price ($)').fill('200');
    await row.getByLabel('Each extra storey ($)').fill('60');
    await row.getByLabel(/1,500 to 2,500 sq ft/).fill('25');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(row.getByText('Shown', { exact: true })).toBeVisible();
    await expect(row.getByLabel('Starting price ($)')).toHaveValue('200.00');
    await expectAccessible(admin, 'instant estimate rates');

    await page.goto('/services/window-cleaning');
    await expect(page.getByRole('checkbox', { name: /^Window Cleaning/ })).toBeChecked();
    await page.getByLabel('Junk Removal', { exact: true }).check();
    await nextStep(page, 'Property');
    await expect(page.getByTestId('quote-estimate-ask')).toContainText('storeys');
    await page.getByRole('group', { name: /Storeys/ }).getByLabel('2', { exact: true }).check();
    await page.getByLabel('1,500 to 2,500 sq ft').check();
    const range = page.getByTestId('quote-estimate');
    await expect(range).toContainText('$275 to $375');
    await expect(range).toContainText('Your written quote is the price.');
    await expect(range).toContainText('Junk Removal');
    // a commercial property is always looked at first
    await page.getByLabel('Commercial', { exact: true }).check();
    await expect(range).toHaveCount(0);
    await page.getByLabel('House', { exact: true }).check();
    await expect(range).toContainText('$275 to $375');
    await nextStep(page, 'Contact');
    await page.locator('#name').fill('Rae Range');
    await page.locator('#email').fill(email);
    await expectAccessible(page, 'quote form with a range');
    await page.getByRole('button', { name: 'Send My Request' }).click();
    await page.getByRole('link', { name: 'See your request' }).click();
    await expect(page.getByText('$275 to $375 before HST')).toBeVisible();
    await admin.goto(`/staff/leads/${sql(`select id from app.lead where email = '${email}'`)}`);
    await expect(admin.getByTestId('request-bits')).toContainText('$275 to $375 before HST');
  } finally {
    await ctx.close();
  }
});

// REQ-148: a set price is booked without staff: pick the service, see the price, pick the day
test('a service with a set price goes from Book it to the quote page', async ({ page }) => {
  const email = `${unique('setprice')}@example.test`;
  sql("insert into app.quote_rate (service_slug, base_cents, medium_pct, spread_pct) values ('pressure-washing', 20000, 50, 0) on conflict (service_slug) do update set base_cents = 20000, storey_cents = null, medium_pct = 50, spread_pct = 0");
  await page.goto('/quote?service=pressure-washing');
  // the link named the work, so the form starts at what sets the price
  await expect(page.getByRole('heading', { name: 'Tell us about the property' })).toBeVisible();
  await expect(page.getByTestId('quote-estimate-ask')).toContainText('to see a price');
  await page.getByLabel('1,500 to 2,500 sq ft').check();
  await expect(page.getByTestId('quote-estimate')).toContainText('Your price: $300 plus HST');
  await expectAccessible(page, 'quote form with a set price');
  await page.locator('#address').fill('9 Test Road'); await page.locator('#city').fill('Toronto');
  await nextStep(page, 'Contact');
  await page.locator('#name').fill('Sage Price'); await page.locator('#email').fill(email);
  await page.getByRole('button', { name: 'Continue to Booking' }).click();
  await page.waitForURL(/\/q\/[0-9a-f-]{36}$/);
  await expect(page.getByText('$339.00').first()).toBeVisible();
  await expect(page.getByLabel('The date you would like us to come')).toBeVisible();
  expect(sql(`select string_agg(template, ',') from app.notification_outbox where to_address = '${email}'`)).toBe('client_quote_ready');
});

test('the crew with the job reads how to get in, only while the job is open', async ({ page }) => {
  const tag = unique('gate'); const email = `${tag}@example.test`; const code = `Lockbox ${tag.split('-')[1]}`;
  sql(`select public.server('submit_quote_request', '{"services":["gutter-cleaning","window-cleaning"],"email":"${email}","name":"Gia Gate","city":"Ajax","access_notes":"${code}"}')`);
  const staffId = sql(`insert into app.staff (id, email, name, role) values (gen_random_uuid(), '${tag}-s@example.test', 'Gate Tester', 'admin') returning id`).split('\n')[0]!;
  const quote = sql(`select public.door('${staffId}', 'aal2', 'staff_do', 'quote_draft', jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}'))) ->> 'id'`);
  const fleet = sql(`insert into public.cleanguys_fleets (name, slug, owner_email, status) values ('Crew ${tag}', '${tag}', '${tag}-c@example.test', 'active') returning id`).split('\n')[0]!;
  const job = sql(`select (app.quote_book('${quote}')).id`);
  sql(`update public.cleanguys_jobs set fleet_id = '${fleet}', status = 'scheduled', scheduled_date = (now() at time zone 'America/Toronto')::date where id = '${job}'`);
  const cookie = tag.padEnd(43, 'x');
  sql(`insert into app.sub_session (fleet_id, token_sha256, expires_at) values ('${fleet}', encode(sha256('${cookie}'::bytea), 'hex'), now() + interval '1 hour')`);
  const base = process.env.E2E_BASE ?? 'http://localhost:3103';
  await page.context().addCookies([{ name: 'cg_sub', value: cookie, url: base }]);
  await page.goto(`/subcontractor/jobs/${job}`);
  await expect(page.getByTestId('access-notes')).toContainText(code);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Gutter Cleaning and Window Cleaning');
  await expectAccessible(page, 'a job with access notes');
  sql(`update public.cleanguys_jobs set status = 'completed' where id = '${job}'`);
  await page.reload();
  await expect(page.getByTestId('access-notes')).toHaveCount(0);
  expect(await page.content()).not.toContain(code);
});

test('the blog and notes pages are useful before the first post, and a place page has its own season', async ({ page }) => {
  if (sql('select count(*) from app.blog_post') === '0') {
    await page.goto('/blog');
    await expect(page.getByTestId('season-calendar')).toContainText('April to October');
    await expectAccessible(page, 'the empty blog');
  }
  await page.goto('/services/window-cleaning/oakville');
  await expect(page.getByRole('heading', { name: 'When to book window cleaning in Oakville' })).toBeVisible();
  await expect(page.getByText('When is the best time for window cleaning in Oakville?')).toBeVisible();
  await expect(page.getByText(/Canadian Climate Normals/).first()).toBeAttached();
  await expectAccessible(page, 'a place page');
});
