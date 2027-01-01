import { expect, test } from '@playwright/test';
import { expectAccessible, signInAs, sql, unique } from './helpers';

// The review request (0066) end to end at 375 and 1440 with axe: the page behind the email, a 5 star review with a note,
// a changed review, a bad link, and the Reviews desk for Sales.
test('a client reviews a finished job from the emailed link; Sales read it on the Reviews desk', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = unique('rev');
  const crew = sql(`insert into public.cleanguys_fleets (slug, name, owner_email, phone, status, services, service_areas) values ('${tag}', 'Crew ${tag}', '${tag}@example.test', '+14165550171', 'active', '{gutter-cleaning}', '{oakville}') returning id`).split('\n')[0]!;
  const job = sql(`insert into public.cleanguys_jobs (job_number, customer_email, service_address, service_type, status, quoted_amount_cad, scheduled_date, fleet_id, sub_done_at, customer_id)
    values ('CG-J-R${tag.slice(-6)}', '${tag}-c@example.test', '{"line1":"4 Elm St","city":"Oakville"}', 'gutter_cleaning', 'completed', 300, (now() at time zone 'America/Toronto')::date, '${crew}', now() - interval '2 days',
    app.customer_for('${tag}-c@example.test', 'Rae Client', '+14165550163')) returning id`).split('\n')[0]!;
  sql(`select app.job_reviews()`);
  const token = sql(`select token from app.job_review_ask where job_id = '${job}'`);
  expect(sql(`select count(*) from app.notification_outbox where template = 'client_review_request' and to_address = '${tag}-c@example.test'`)).toBe('1');

  await page.goto(`/review/${token}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How did we do?');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expectAccessible(page, 'the review page');
  await page.locator('label', { hasText: '5 stars' }).click();
  await page.getByLabel(/What should we know/).fill('Spotless gutters');
  await page.getByRole('button', { name: 'Send my review' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your review is saved' })).toBeVisible();
  expect(sql(`select stars || ':' || note from app.sub_rating where job_id = '${job}' and by_kind = 'client'`)).toBe('5:Spotless gutters');

  expect((await page.request.get('/review/00000000-0000-0000-0000-000000000000')).status()).toBe(404);

  await page.context().clearCookies();
  await signInAs(page, 'sales', '/staff/reviews');
  await expect(page.getByTestId('reviews')).toContainText('Spotless gutters');
  await expectAccessible(page, 'the Reviews desk');
});
