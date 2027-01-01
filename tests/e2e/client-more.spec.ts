import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, signInClient, sql, unique } from './helpers';
import { nextStep } from './quote-form';

// 0125 to 0127 (REQ-068) at 375 and 1440 with axe: a gift card bought, used and voided; a friend's link; the client's
// account after a job (book again, a problem with a photo, our answer and free visit, the documents) and the desks.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const setting = (key: string, value: string) => sql(`update app.settings set value = '${value}' where key = '${key}'`);
const today = `(now() at time zone 'America/Toronto')::date`;
/** A finished job of a client, with its quote and an open invoice. */
function doneJob(tag: string) {
  const email = `${tag}@example.test`;
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas) values ('${tag}', 'Crew ${tag}', '${tag}-crew@example.test', '+15550100171', 'active', '{gutter-cleaning}', '{oakville}') returning id`).split('\n')[0]!;
  sql(`select public.server('submit_quote_request', '{"service":"gutter-cleaning","email":"${email}","name":"Dana ${tag}","city":"Oakville","address":"12 Test Lane","postal":"L6J 1A1"}')`);
  const job = sql(`do $$ declare q record; begin
    perform app.quote_draft(jsonb_build_object('request_id', (select id from app.quote_request where email = '${email}')));
    select * into q from public.cleanguys_quotes where customer_email = '${email}';
    update app.quote_line set unit_cents = 20000, total_cents = 20000 where quote_id = q.id;
    perform app.quote_recalc(q.id);
    update public.cleanguys_quotes set status = 'sent', sent_at = now(), expires_at = now() + interval '5 days', signed_at = now(), chosen_date = ${today} where id = q.id;
    perform app.quote_book(q.id);
  end $$; select job_id from public.cleanguys_quotes where customer_email = '${email}'`).split('\n').pop()!;
  sql(`update public.cleanguys_jobs set status = 'completed', fleet_id = '${crew}', scheduled_date = ${today}, sub_done_at = now() where id = '${job}'`);
  sql(`select app.invoice_make(jsonb_build_object('job_id', '${job}'))`);
  return { email, crew, job, number: sql(`select job_number from public.cleanguys_jobs where id = '${job}'`), invoice: sql(`select view_token from public.cleanguys_invoices where job_id = '${job}'`) };
}

test('a gift card is bought, pays part of an invoice, and Finance look it up and void it', async ({ page, browser }) => {
  test.setTimeout(150_000);
  setting('gift_cards_on', 'true');
  const tag = unique('gift');
  const j = doneJob(tag);
  await page.goto('/gift-cards');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expectAccessible(page, 'gift cards');
  await page.getByLabel('Other').check();
  await page.getByLabel(/^Your amount/).fill('5');
  await page.getByLabel('Their name').fill('Rita Receiver');
  await page.getByLabel('Their email').fill(`${tag}-to@example.test`);
  await page.getByLabel(/A message for them/).fill('Happy new home');
  await page.getByLabel('Your name').fill('Bo Buyer');
  await page.getByLabel(/^Your email/).fill(`${tag}-buyer@example.test`);
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await expect(page.getByText('Choose an amount from $25.00 to $500.00.')).toBeVisible();
  await page.getByLabel(/^Your amount/).fill('60');
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await page.waitForURL(/\/pay\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pay for your gift card');
  await page.getByRole('button', { name: 'Pay $60.00' }).click();
  await expect(page.getByTestId('paid')).toContainText('goes to them by email');
  const code = sql(`select vars ->> 'code' from app.notification_outbox where template = 'client_gift_card' and to_address = '${tag}-to@example.test'`);
  expect(code).toMatch(/^GC(-[0-9A-F]{4}){4}$/);
  await page.getByRole('link', { name: 'Back to gift cards' }).click();
  await page.getByLabel('Gift card code').fill(code.toLowerCase());
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('This gift card holds $60.00. It never expires.')).toBeVisible();

  await page.goto(`/invoice/${j.invoice}`);
  await expect(page.getByRole('button', { name: 'Pay $226.00 by card' })).toBeVisible();
  await page.getByText('Have a gift card?').click();
  await expectAccessible(page, 'the invoice with a gift card');
  await page.getByLabel('Gift card code').fill(code);
  await page.getByLabel(/^Amount to use/).fill('40');
  await page.getByRole('button', { name: 'Use my gift card' }).click();
  await expect(page.getByTestId('gift-paid')).toHaveText('$40.00');
  await expect(page.getByRole('button', { name: 'Pay $186.00 by card' })).toBeVisible();

  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const desk = await ctx.newPage();
  await signInAs(desk, 'finance', '/staff/gift-cards');
  await desk.getByLabel('Code, number, name or email').fill(code);
  await desk.getByRole('button', { name: 'Look up' }).click();
  const row = desk.getByTestId('gift-rows').getByRole('listitem').first();
  await expect(row).toContainText('$20.00 of $60.00 left');
  await expect(row).not.toContainText(code);
  await expectAccessible(desk, 'the gift card desk');
  await row.getByText('Void it').click();
  await row.getByLabel('Why').fill('The buyer asked for it');
  await row.getByRole('button', { name: 'Void the card' }).click();
  await expect(row.getByRole('button', { name: 'Give the money back' })).toBeVisible();
  await row.getByRole('button', { name: 'Give the money back' }).click();
  await expect.poll(() => sql(`select status || ':' || balance_cents from app.gift_card where to_email = '${tag}-to@example.test'`)).toBe('void:0');
  await signInAs(desk, 'dispatch', '/staff/gift-cards');
  await expect(desk.getByText('Your role does not include this')).toBeVisible();
  await ctx.close();
});

test('gift cards off: the page is not there', async ({ page }) => {
  setting('gift_cards_on', 'false');
  sql(`update app.gift_card set status = 'held' where status = 'active' and balance_cents > 0`);
  expect((await page.request.get('/gift-cards')).status()).toBe(404);
  sql(`update app.gift_card set status = 'active' where status = 'held'`);
});

test('a friend uses a client link and gets the percent on the quote', async ({ page }) => {
  const tag = unique('friend');
  const code = sql(`select split_part(app.client_refer('${tag}-ref@example.test') ->> 'url', 'friend=', 2)`);
  await page.goto(`/quote?friend=${code}&service=gutter-cleaning`);
  await expect(page.getByTestId('friend-offer')).toContainText('10% off your first job');
  await expectAccessible(page, 'the quote form from a friend');
  // a link that names the service starts at the property (REQ-148)
  await nextStep(page, 'Contact');
  await page.locator('#name').fill('Fran Friend');
  await page.locator('#email').fill(`${tag}@example.test`);
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toBeVisible();
  expect(sql(`select status from app.referral where friend_key = '${tag}@example.test'`)).toBe('open');
  // the service the link named is on the request
  expect(sql(`select array_to_string(service_slugs, ',') from app.quote_request where email = '${tag}@example.test'`)).toBe('gutter-cleaning');
  await page.goto('/quote?friend=ZZZZZZZZ');
  await expect(page.getByTestId('friend-offer')).toHaveCount(0);
});

test('a seasonal reminder opens a request with the address filled in, and never the email', async ({ page }) => {
  const tag = unique('season');
  const j = doneJob(tag);
  const token = sql(`insert into app.season_notice (email, service_slug, year, job_id) values ('${j.email}', 'gutter-cleaning', 2020, '${j.job}') returning token`).split('\n')[0]!;
  await page.goto(`/quote?again=${token}`);
  await expect(page.locator('#address')).toHaveValue('12 Test Lane');
  expect(await page.content()).not.toContain(j.email);
  await expect(page.getByRole('checkbox', { name: /^Gutter Cleaning/ })).toBeChecked();
  await nextStep(page, 'Property');
  await nextStep(page, 'Contact');
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toBeVisible();
  expect(sql(`select count(*) from app.quote_request where email = '${j.email}'`)).toBe('2');
});

test('after the job: book again, report a problem with a photo, a free visit, and the documents', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const tag = unique('after');
  const j = doneJob(tag);
  await signInClient(page, j.email);
  await page.goto('/account');
  await expect(page.getByTestId('refer')).toContainText('10% off their first job');
  await expect(page.getByLabel('Your link')).toHaveValue(/\/quote\?friend=[A-Z0-9]{8}$/);
  await expectAccessible(page, 'the account home');

  await page.goto(`/account/jobs/${j.job}`);
  await page.getByRole('button', { name: 'Book again' }).click();
  await expect(page.getByText(/^Request CG-Q-\d+ sent/)).toBeVisible();
  await page.getByTestId('report-problem').getByText('Report a problem', { exact: true }).click();
  await expectAccessible(page, 'the job after it is done');
  await page.getByLabel('What is it about?').selectOption('missed');
  await page.getByLabel('What is wrong, and where?').fill('The back gutter by the shed was not cleaned.');
  await page.getByTestId('problem-photos-input').setInputFiles({ name: 'gutter.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Send the report' }).click();
  await expect(page.getByTestId('problem')).toContainText('we are looking at it');
  await expect(page.getByTestId('problem')).toContainText('1 photo');
  await expect(page.getByTestId('report-problem')).toHaveCount(0);

  const ctx = await browser.newContext({ viewport: page.viewportSize()! });
  const dispatch = await ctx.newPage();
  await signInAs(dispatch, 'dispatch', '/staff/incidents');
  const row = dispatch.getByTestId('incidents').getByRole('listitem').filter({ hasText: j.number });
  await expect(row).toContainText('The back gutter by the shed');
  const photo = await row.getByRole('link', { name: 'Photo 1' }).getAttribute('href');
  expect((await dispatch.request.get(photo!)).status()).toBe(200);
  await row.getByText('Come back and make it right').click();
  await expectAccessible(dispatch, 'Problems on jobs');
  await row.getByLabel('Day').fill(sql(`select (${today} + 5)::text`));
  await row.getByRole('combobox').selectOption(j.crew);
  await row.getByRole('button', { name: 'Book the free visit' }).click();
  await expect(row.getByText(/^Free visit/)).toBeVisible();
  await ctx.close();

  await page.reload();
  await expect(page.getByTestId('problem')).toContainText('We come back on');
  await expect(page.getByTestId('problem')).toContainText('nothing to pay');
  await expectAccessible(page, 'the job with our visit');

  await page.goto('/account/documents');
  await expect(page.getByTestId('papers')).toContainText('Invoice CG-I-');
  await expectAccessible(page, 'the documents');
  for (const kind of ['quote', 'invoice']) {
    const pdf = await page.request.get((await page.getByRole('link', { name: `Download ${kind}` }).first().getAttribute('href'))!);
    expect(pdf.headers()['content-type']).toBe('application/pdf');
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  }
  const mine = await page.getByRole('link', { name: 'Download invoice' }).first().getAttribute('href');
  await signInClient(page, `${tag}-other@example.test`);
  expect((await page.request.get(mine!)).status(), 'another client cannot open it').toBe(404);
});

test('an Admin sees the friends sent and who would get a seasonal reminder, before it is on', async ({ page }) => {
  await signInAs(page, 'admin', '/staff/promos');
  await expect(page.getByText('Off: nothing is sent. This is who would get one.')).toBeVisible();
  await expect(page.getByTestId('season')).toContainText('Gutter Cleaning');
  await expectAccessible(page, 'Promo codes');
  // the greetings of every holiday (0170): on, 25 of them, and a refusal keeps what was typed
  await page.getByRole('link', { name: 'Holiday greetings' }).click();
  await expect(page.locator('.hgr__list > li')).toHaveCount(25);
  await expect(page.locator('.hgr__state')).toHaveText('On');
  await page.getByText('Change the gift').click();
  await expectAccessible(page, 'Holiday greetings');
  const row = page.locator('[data-holiday="canada_day"]');
  await row.getByText('Edit', { exact: true }).click();
  await row.getByLabel('Next day (7 days either way)').fill('2036-07-20');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Move the day by 7 days at most')).toBeVisible();
  await expect(row.getByLabel('Next day (7 days either way)')).toHaveValue('2036-07-20');
});
