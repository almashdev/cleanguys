import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTracking, extrasApi } from './api/extras.ts';
import { createApi } from './api.ts';

const T = 'a'.repeat(64);
test('a deep link keeps a referral that is a uuid and the three tracked tags, capped', () => {
  const from = '11111111-2222-4333-8444-555555555555';
  assert.deepEqual(applyTracking({ from, utm_source: 'mail', utm_medium: 'email', utm_campaign: 'c'.repeat(200), evil: 'x' }), { from, utm: { utm_source: 'mail', utm_medium: 'email', utm_campaign: 'c'.repeat(80) } });
  assert.deepEqual(applyTracking({ from: 'not-a-uuid' }), { from: '', utm: {} }); assert.deepEqual(applyTracking(undefined), { from: '', utm: {} });
});
test('the widget calls use the site routes and the right person', async () => {
  const seen: Array<{ url: string; auth: string | undefined; body?: string }> = [];
  const api = createApi('https://x.test/api/m/v1', 1, { get: async (w) => (w === 'staff' ? 's'.repeat(43) : null), refresh: async () => null }, async (url, init) => { seen.push({ url, auth: init.headers.authorization, body: init.body }); return { status: 200, json: async () => ({ ok: true, data: {} }) }; });
  const x = extrasApi(api.call);
  await x.chat({ action: 'poll', token: T, after: 3 }); await x.cookieChoice('v', 'essential'); await x.referral('a b'); await x.guideState('staff'); await x.guideDo('client', { op: 'pref', on: true }); await x.chat({ action: 'open', vid: 'v' });
  assert.deepEqual(seen.map((c) => c.url.replace('https://x.test/api/m/v1', '')), ['/chat', '/public/cookie-choice', '/public/referral/a%20b', '/guide-me', '/guide-me?as=client', '/chat/open']);
  assert.equal(seen[0]!.auth, undefined); assert.equal(seen[3]!.auth, `Bearer ${'s'.repeat(43)}`);
  assert.equal(JSON.parse(seen[1]!.body!).choice, 'essential');
});
