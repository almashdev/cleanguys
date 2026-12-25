import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, type TokenStore } from '../api.ts';
import { dayAt, fleetApi, mapsQuery, payLabel, place } from './fleet.ts';
import { fileName, investorApi } from './investor.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: string };
const store: TokenStore = { get: async (w) => (w === 'fleet' ? 'F'.repeat(43) : w === 'investor' ? 'I'.repeat(43) : null), refresh: async () => null };
const make = (seen: Seen[], status = 200, payload: unknown = { ok: true, data: {} }) => createApi('https://x.test/api/m/v1', 2, store, async (url, init) => { seen.push({ url, ...init }); return { status, json: async () => payload }; });

test('fleet calls carry the fleet token, never the investor one, and a public call none', async () => {
  const seen: Seen[] = []; const f = fleetApi(make(seen).call);
  await f.home(); await f.copy(); await f.begin('a@example.test');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'F'.repeat(43)}`);
  assert.equal(seen[1]!.headers.authorization, undefined); assert.equal(seen[2]!.headers.authorization, undefined);
  assert.equal(seen[0]!.url, 'https://x.test/api/m/v1/fleet/home');
});
test('fleet jobs filter by status, and ids are encoded', async () => {
  const seen: Seen[] = []; const f = fleetApi(make(seen).call);
  await f.jobs(); await f.jobs('in_progress'); await f.job('../x'); await f.advance('a b', 'en_route', { lat: 1, lng: 2 });
  assert.ok(seen[0]!.url.endsWith('/fleet/jobs')); assert.ok(seen[1]!.url.endsWith('/fleet/jobs?status=in_progress'));
  assert.ok(seen[2]!.url.endsWith('/fleet/jobs/..%2Fx')); assert.ok(seen[3]!.url.endsWith('/fleet/jobs/a%20b/status'));
  assert.deepEqual(JSON.parse(seen[3]!.body!), { status: 'en_route', gps: { lat: 1, lng: 2 } });
});
test('a save that may be sent twice carries its key, and only then', async () => {
  const seen: Seen[] = []; const f = fleetApi(make(seen).call);
  await f.advance('a', 'completed', null, 'k-1'); await f.advance('a', 'completed', null);
  assert.equal(seen[0]!.headers['idempotency-key'], 'k-1'); assert.equal(seen[1]!.headers['idempotency-key'], undefined);
});
test('a file goes with a client token that still lasts a minute, renewed when it does not', async () => {
  const jwt = (exp: number) => `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.s`;
  const at = Math.floor(Date.now() / 1000); let held = jwt(at + 3600);
  const api = createApi('https://x.test', 2, { get: async (w) => (w === 'client' ? held : null), refresh: async () => 'fresh' }, async () => ({ status: 200, json: async () => ({}) }));
  assert.equal(await api.token('client'), held); held = jwt(at + 20); assert.equal(await api.token('client'), 'fresh'); assert.equal(await api.token('crew'), null);
});
test('investor calls carry the investor token', async () => {
  const seen: Seen[] = []; const i = investorApi(make(seen).call);
  await i.home(); await i.open('abc'); await i.finish('ABCD');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'I'.repeat(43)}`); assert.ok(seen[1]!.url.endsWith('/investor/documents/abc/open')); assert.equal(seen[2]!.headers.authorization, undefined);
});
test('a refused session comes back as auth', async () => {
  const seen: Seen[] = []; const r = await fleetApi(make(seen, 401, { ok: false, code: 'auth', error: 'Sign in again to continue.' }).call).home();
  assert.equal(r.ok, false); assert.equal(!r.ok && r.code, 'auth'); assert.equal(seen.length, 1);
});
test('small text helpers', () => {
  assert.equal(dayAt(null, null), 'No date yet'); assert.equal(dayAt('2026-12-24', null), 'Thu, Dec\u00a024'); assert.match(dayAt('2026-12-24', '09:00:00'), /^Thu, Dec\u00a024, 9:00/); assert.equal(place({ line1: '1 Main St', city: 'Ajax' }), '1 Main St, Ajax'); assert.equal(place({ line1: null, city: 'Ajax' }), 'Ajax');
  assert.equal(payLabel({ payout_cents: 8000, quoted_cents: 1 }, (c) => `$${c / 100}`), '$80'); assert.equal(payLabel({ payout_cents: null, quoted_cents: 5000 }, (c) => `$${c / 100}`), '~$50'); assert.equal(payLabel({ payout_cents: null, quoted_cents: null }, () => ''), 'Not set');
  assert.ok(mapsQuery({ line1: '1 A St', city: 'B C' }).endsWith('1%20A%20St%2C%20B%20C')); assert.equal(fileName('Business plan'), 'Business-plan.pdf'); assert.equal(fileName('///'), 'document.pdf');
});
