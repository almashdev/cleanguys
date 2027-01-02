import { expect, test, type APIRequestContext } from '@playwright/test';
import { keepRates, signInAs, sql, unique } from './helpers';

// REQ-120: what the phone app reads and sends for the newer website features, over the app's own API, seen again on the website:
// a request for two services with a price range, a photo and a gate code; the lead as Sales see it; the links that stay private.
// the prices of this file are its own
let giveBack = () => {};
test.beforeAll(() => { giveBack = keepRates(); });
test.afterAll(() => giveBack());
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const api = async <T>(r: APIRequestContext, method: 'GET' | 'POST', path: string, data?: unknown, want = 200): Promise<T> => {
  const x = await r.fetch(`/api/m/v1${path}`, { method, ...(data ? { data } : {}) });
  expect(x.status(), `${method} ${path}`).toBe(want);
  return ((await x.json()) as { data: T }).data;
};
test('a request from the app has its services, range and photo on the website, and its gate code stays with the crew', async ({ page, request }) => {
  const tag = unique('appreq'); const email = `${tag}@example.test`;
  sql(`insert into app.quote_rate (service_slug, base_cents, storey_cents, medium_pct, large_pct, xlarge_pct, spread_pct) select s, 18000, 6000, 20, 50, 90, 15 from unnest(array['window-cleaning', 'gutter-cleaning']) s on conflict (service_slug) do update set base_cents = 18000, storey_cents = 6000, medium_pct = 20, large_pct = 50, xlarge_pct = 90, spread_pct = 15`);
  const opt = await api<{ services: Array<{ slug: string }>; asks: Array<{ key: string }>; photos_max: number }>(request, 'GET', '/client/quote-options');
  expect(opt.photos_max).toBeGreaterThan(0); expect(opt.asks.map((q) => q.key)).toContain('storeys');
  const work = { services: ['window-cleaning', 'gutter-cleaning'], details: { storeys: '2', property: 'medium' }, property_type: 'house' };
  const { estimate } = await api<{ estimate: { low_cents: number; high_cents: number; lines: unknown[] } }>(request, 'POST', '/client/estimate', work);
  expect(estimate.lines).toHaveLength(2); expect(estimate.high_cents).toBeGreaterThan(estimate.low_cents);

  const token = sql(`select public.server('submit_quote_request', jsonb_build_object('service', 'window-cleaning', 'services', '["window-cleaning","gutter-cleaning"]'::jsonb, 'details', '{"storeys":"2","property":"medium"}'::jsonb, 'access_notes', 'Gate code 4417', 'email', '${email}', 'name', 'Dana ${tag}', 'city', 'Oakville', 'address', '12 Test Lane')) ->> 'token'`);
  await api(request, 'POST', `/client/request/${token}/photo`, { data: PNG });
  await api(request, 'POST', `/client/request/${token}/photo`, { data: Buffer.from('not a photo').toString('base64') }, 422);
  const mine = await api<Record<string, unknown>>(request, 'GET', `/client/request/${token}`);
  expect(JSON.stringify(mine)).toContain('Gutter Cleaning'); expect(JSON.stringify(mine)).not.toContain('Gate code 4417'); // the words, not the digits: a time stamp can hold 4417

  await signInAs(page, 'sales', `/staff/leads/${sql(`select lead_id from app.quote_request where email = '${email}'`)}`);
  const bits = page.getByTestId('request-bits');
  await expect(bits).toContainText('Window Cleaning'); await expect(bits).toContainText('Gutter Cleaning'); await expect(bits).toContainText('Only the crew with the job sees them'); await expect(bits.getByRole('img')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText('Gate code 4417');
});
test('the app asks for a sign-in before anything of a client, and a guessed link opens nothing', async ({ request }) => {
  for (const p of ['/client/papers', '/client/refer']) await api(request, 'GET', p, undefined, 401);
  await api(request, 'GET', '/client/partner/00000000-0000-4000-8000-000000000000', undefined, 404);
  await api(request, 'POST', '/client/invoice/00000000-0000-4000-8000-000000000000/gift', { code: 'GC-0000-0000-0000-0000', amount: '1' }, 422); // the database says the invoice was not found
});
