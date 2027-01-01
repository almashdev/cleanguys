import { expect, test } from '@playwright/test';
import { signInAs, sql, unique } from './helpers';
import { nextStep } from './quote-form';

test('a quote request from a city page reaches staff within 2 seconds and queues the client email', async ({ page, browser }) => {
  const tag = unique('dana');
  const email = `${tag}@example.test`;
  const name = `Dana ${tag.split('-')[1]}`;   // a name of this run only, so an older lead can never satisfy the check
  // staff are already looking at the leads list
  const staffCtx = await browser.newContext({ viewport: page.viewportSize()! });
  const staffPage = await staffCtx.newPage();
  await signInAs(staffPage, 'sales', '/staff/leads');
  await expect(staffPage.getByRole('heading', { name: 'Leads', level: 1 })).toBeVisible();

  await page.goto('/locations/oakville');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Oakville');
  await page.getByRole('checkbox', { name: /^Gutter Cleaning/ }).check();
  await nextStep(page, 'Property');
  await expect(page.locator('#city')).toHaveValue('Oakville');
  await page.locator('#address').fill('12 Test Lane');
  await page.locator('#postal').fill('L6H 1A1');
  await nextStep(page, 'Contact');
  await page.locator('#name').fill(name);
  await page.locator('#email').fill(email);
  await page.locator('#phone').fill('(555) 010-0142');
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toContainText('We got your request');
  const sentAt = Date.now();
  // no reload: the list updates by itself
  await expect(staffPage.getByTestId('leads-table').getByText(name)).toBeVisible({ timeout: 2000 });
  expect(Date.now() - sentAt).toBeLessThanOrEqual(2000);

  expect(sql(`select count(*) from app.notification_outbox where template = 'client_request_received' and to_address = '${email}'`)).toBe('1');
  expect(sql(`select in_service_area from app.quote_request where email = '${email}'`)).toBe('t');
  expect(sql(`select count(*) from app.todo t join app.lead l on l.id = t.lead_id where l.email = '${email}' and t.done_at is null`)).toBe('1');

  // the client's own page, by the private link
  await page.getByRole('link', { name: 'See your request' }).click();
  await expect(page.getByTestId('request-status')).toHaveText('Received');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  // staff take the lead and mark it contacted: the follow-up closes itself
  await staffPage.getByTestId('leads-table').getByRole('link', { name }).click();
  await staffPage.getByRole('button', { name: 'Take this lead' }).click();
  await expect(staffPage.getByText('Owner: Sales Tester')).toBeVisible();
  await staffPage.getByRole('button', { name: 'Save status' }).click();
  await expect(staffPage.getByText('Status saved.')).toBeVisible();
  expect(sql(`select count(*) from app.todo t join app.lead l on l.id = t.lead_id where l.email = '${email}' and t.done_at is null`)).toBe('0');
  await staffCtx.close();
});

test('an address outside the service area is told so in plain words and still saved as a lead', async ({ page }) => {
  const email = `${unique('far')}@example.test`;
  await page.goto('/quote');
  await page.getByRole('checkbox', { name: /^Snow Removal/ }).check();
  await nextStep(page, 'Property');
  await page.locator('#city').fill('Ottawa');
  await nextStep(page, 'Contact');
  await page.locator('#name').fill('Far Away');
  await page.locator('#email').fill(email);
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByTestId('quote-result')).toContainText('outside the area our crews cover');
  expect(sql(`select in_service_area from app.lead where email = '${email}'`)).toBe('f');
});

test('a form that cannot send lists what is missing and keeps what was typed', async ({ page }) => {
  await page.goto('/quote');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'One thing to fix' })).toContainText('the service you need');
  await page.getByLabel('Junk Removal', { exact: true }).check();
  await nextStep(page, 'Property');
  await nextStep(page, 'Contact');
  await page.getByRole('button', { name: 'Send My Request' }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'missing' });
  await expect(alert).toContainText('your name');
  await expect(alert).toContainText('a phone number or an email address');
  await page.locator('#name').fill('Only Name');
  await page.getByRole('button', { name: 'Send My Request' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'One thing to fix' })).toContainText('a phone number or an email address');
  await expect(page.locator('#name')).toHaveValue('Only Name');
});

test('the contact form saves a message as a lead', async ({ page }) => {
  const email = `${unique('msg')}@example.test`;
  await page.goto('/contact');
  await page.locator('#c_email').fill(email);
  await page.locator('#c_message').fill('Do you clean condo windows?');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'We got your message' })).toBeVisible();
  expect(sql(`select form from app.lead where email = '${email}'`)).toBe('contact');
});
