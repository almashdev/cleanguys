import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, lastSignInLink, signInClient, unique } from './helpers';

// Continue with an Almash account (REQ-114), against the fake hub and the fake sign-in service; and the page a client wanted.
const HUB = process.env.FAKE_HUB_URL ?? 'http://127.0.0.1:3193';
const AUTH = process.env.FAKE_SUPABASE_URL ?? `http://127.0.0.1:${process.env.FAKE_SUPABASE_PORT ?? '3194'}`;
const post = async (url: string, body: object) => (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const hubCustomer = (b: { email: string } | { refusal: 'switched_off' | 'cancelled' }) => post(`${HUB}/__customer`, b);
const press = (page: Page) => page.getByRole('link', { name: /Almash account/ }).click();
// the fake hub has one person at a time
test.describe.configure({ mode: 'serial' });

test('a client continues with their Almash account and lands on the page they wanted', async ({ page }) => {
  const email = `${unique('alm')}@example.test`;
  await post(`${AUTH}/__user`, { email });
  await hubCustomer({ email });
  await page.goto('/account/history');
  await page.waitForURL((u) => u.pathname === '/account/login');
  expect(new URL(page.url()).searchParams.get('next')).toBe('/account/history');
  await expectAccessible(page, 'sign-in with the Almash button');
  await press(page);
  await page.waitForURL((u) => u.pathname === '/account/history');
  await page.goto('/account/login?next=/account/invoices');
  expect(new URL(page.url()).pathname, 'signed in already').toBe('/account/invoices');
});

test('a new address gets an account', async ({ page }) => {
  await hubCustomer({ email: `${unique('new')}@example.test` });
  await page.goto('/account/login');
  await press(page);
  await page.waitForURL((u) => u.pathname === '/account');
});

test('an account someone else made for an unproven address loses its password and sessions first', async ({ page }) => {
  const email = `${unique('victim')}@example.test`;
  const planted = (await (await post(`${AUTH}/__user`, { email, unconfirmed: true, password: 'attacker-knows-this' })).json()) as { user: { id: string }; access_token: string };
  const attacker = { me: () => fetch(`${AUTH}/auth/v1/user`, { headers: { authorization: `Bearer ${planted.access_token}` } }), password: () => post(`${AUTH}/auth/v1/token?grant_type=password`, { email, password: 'attacker-knows-this' }) };
  expect((await attacker.me()).status).toBe(200);
  await hubCustomer({ email });
  await page.goto('/account/login');
  await press(page);
  await page.waitForURL((u) => u.pathname === '/account');
  expect((await attacker.me()).status, 'the old session').toBe(401);
  expect((await attacker.password()).status, 'the old password').toBe(400);
});

test('a blocked account, a switched off login, a no and an old link each say so and sign nobody in', async ({ page }) => {
  const email = `${unique('blocked')}@example.test`;
  await post(`${AUTH}/__user`, { email, banned: true });
  for (const [who, reason] of [[{ email }, 'closed'], [{ refusal: 'switched_off' }, 'switched_off'], [{ refusal: 'cancelled' }, 'cancelled']] as const) {
    await hubCustomer(who);
    await page.goto('/account/login?next=/account/invoices');
    await press(page);
    await page.waitForURL((u) => u.pathname === '/account/login' && u.searchParams.get('almash') === reason);
    await expect(page.getByTestId('almash-notice'), reason).toBeVisible();
  }
  await page.goto('/account/almash/callback?code=used-before&state=wrong');
  await page.waitForURL((u) => u.pathname === '/account/login' && u.searchParams.get('almash') === 'expired');
  await expectAccessible(page, 'the Almash notice');
  await page.goto('/account');
  expect(new URL(page.url()).pathname).toBe('/account/login');
});

test('an email link keeps the page the client wanted, and never leaves the site', async ({ page }) => {
  const email = `${unique('link')}@example.test`;
  await page.goto('/account/invoices');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(lastSignInLink(email));
  await page.locator('#main').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => u.pathname === '/account/invoices');
  await signInClient(page, email);
  await page.goto('/account/login?next=https://evil.example.test/');
  expect(new URL(page.url()).pathname).toBe('/account');
});
