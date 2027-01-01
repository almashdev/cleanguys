import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, linkToken, money, words, type TokenStore } from './api.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: string };
const fake = (replies: Array<{ status: number; payload: unknown }>, seen: Seen[]) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
  seen.push({ url, ...init }); const r = replies.shift() ?? { status: 200, payload: { ok: true, data: {} } }; return { status: r.status, json: async () => r.payload };
};
const store = (client: string | null, crew: string | null, next: string | null = null): TokenStore => ({ get: async (w) => (w === 'client' ? client : crew), refresh: async () => next });

test('a client call carries the client token and the build, never a cookie', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://cleanguys.ca/api/m/v1', 3, store('a.b.c', null), fake([{ status: 200, payload: { ok: true, data: { jobs: [] } } }], seen));
  assert.deepEqual(await api.me(), { ok: true, data: { jobs: [] } });
  assert.equal(seen[0]!.url, 'https://cleanguys.ca/api/m/v1/me');
  assert.equal(seen[0]!.headers.authorization, 'Bearer a.b.c');
  assert.equal(seen[0]!.headers['x-cleanguys-build'], '3');
  assert.equal(seen[0]!.headers.cookie, undefined);
});

test('a crew call uses the crew token, a public call none', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store('c.l.i', 'T'.repeat(43)), fake([], seen));
  await api.crewHome(); await api.meta();
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'T'.repeat(43)}`);
  assert.equal(seen[1]!.headers.authorization, undefined);
});

test('an expired client token is renewed once and the call repeated', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store('old.old.old', null, 'new.new.new'),
    fake([{ status: 401, payload: { ok: false, code: 'auth', error: 'Sign in again to continue.' } }, { status: 200, payload: { ok: true, data: { jobs: [] } } }], seen));
  assert.equal((await api.me()).ok, true);
  assert.equal(seen.length, 2);
  assert.equal(seen[1]!.headers.authorization, 'Bearer new.new.new');
});

test('when the renewal fails the person is asked to sign in again, with no loop', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store('old.old.old', null, null), fake([{ status: 401, payload: { ok: false, code: 'auth', error: 'Sign in again to continue.' } }], seen));
  const r = await api.me();
  assert.equal(r.ok, false); assert.equal(seen.length, 1);
});

test('ids are encoded', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store('a.b.c', 'T'.repeat(43)), fake([], seen));
  await api.job('../me'); await api.crewStatus('a b', 'completed');
  assert.equal(seen[0]!.url, 'https://x.test/jobs/..%2Fme');
  assert.equal(seen[1]!.url, 'https://x.test/crew/jobs/a%20b/status');
  assert.equal(seen[1]!.body, '{"status":"completed"}');
});

test('offline and odd answers become plain words', async () => {
  const api = createApi('https://x.test', 1, store(null, null), async () => { throw new Error('net'); });
  assert.deepEqual(await api.meta(), { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' });
  const api2 = createApi('https://x.test', 1, store(null, null), fake([{ status: 502, payload: '<html>' }, { status: 502, payload: '<html>' }], []));
  assert.equal((await api2.meta()).ok, false);
});

test('a read asks once more while the site starts again, a write is never sent twice', async () => {
  const reads: Seen[] = [], writes: Seen[] = [];
  assert.equal((await createApi('https://x.test', 1, store(null, null), fake([{ status: 502, payload: '<html>' }], reads)).meta()).ok, true);
  assert.equal(reads.length, 2);
  assert.equal((await createApi('https://x.test', 1, store(null, 'T'.repeat(43)), fake([{ status: 502, payload: '<html>' }], writes)).crewStatus('a', 'completed')).ok, false);
  assert.equal(writes.length, 1);
});

test('money, words and the email link token read like the site', () => {
  assert.equal(money(123456), '$1,234.56');
  assert.equal(words('en_route'), 'En route');
  const t = 'A'.repeat(43);
  assert.equal(linkToken(`https://cleanguys.ca/subcontractor/sign-in/${t}`), t);
  assert.equal(linkToken('https://cleanguys.ca/subcontractor/sign-in/short'), null);
  assert.equal(linkToken('https://evil.test/x'), null);
  assert.equal(linkToken(`https://evil.test/subcontractor/sign-in/${t}`), null);
});

test('phone alerts use the client routes for a client and the crew routes for a crew member, each with its own token', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://cleanguys.ca/api/m/v1', 1, store('client.tok', 'crew.tok'), fake([], seen));
  await api.pushRegister('client', 't'.repeat(30), 'ios', 'iPhone');
  await api.pushRegister('crew', 't'.repeat(30), 'android', 'Pixel');
  await api.pushRemove('crew', null);
  await api.pushTest('client');
  assert.deepEqual(seen.map((s) => s.url.replace('https://cleanguys.ca/api/m/v1', '')), ['/push', '/crew/push', '/crew/push/remove', '/push/test']);
  assert.equal(seen[0]!.headers.authorization, 'Bearer client.tok');
  assert.equal(seen[1]!.headers.authorization, 'Bearer crew.tok');
});

test('a signed-out form sends the phone proof over the exact body in x-attest, and the proof can ask the server', async () => {
  const seen: Seen[] = []; const bodies: string[] = [];
  const api = createApi('https://x.test', 1, store(null, null), fake([{ status: 200, payload: { ok: true, data: { challenge: 'ch', project: '123456789' } } }], seen),
    async (body, ask) => { bodies.push(body); const c = await ask.challenge('form'); return { platform: 'android', token: 'tok', challenge: c!.challenge }; });
  await api.call('public', 'POST', '/public/quote', { name: 'Ana' });
  assert.equal(seen[0]!.url, 'https://x.test/attest/challenge?purpose=form');
  assert.deepEqual(bodies, ['{"name":"Ana"}']);
  assert.equal(seen[1]!.body, bodies[0]);
  assert.deepEqual(JSON.parse(seen[1]!.headers['x-attest']!), { platform: 'android', token: 'tok', challenge: 'ch' });
});
test('an iPhone key is registered through the server once the proof asks for it', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store(null, null), fake([], seen),
    async (_b, ask) => (await ask.register({ keyId: 'k', attestation: 'a', challenge: 'c' })) ? null : null);
  await api.call('public', 'POST', '/chat/open', { action: 'open' });
  assert.equal(seen[0]!.url, 'https://x.test/attest/register');
  assert.deepEqual(JSON.parse(seen[0]!.body!), { keyId: 'k', attestation: 'a', challenge: 'c' });
});
test('a signed-in client chats with their sign-in on every call; a visitor and every other open call send none', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, store('a.b.c', null), fake([], seen));
  await api.call('public', 'POST', '/chat/open', { action: 'open' }); await api.call('public', 'POST', '/chat', { action: 'poll' }); await api.call('public', 'POST', '/public/typed', {});
  await createApi('https://x.test', 1, store(null, null), fake([], seen)).call('public', 'POST', '/chat/open', { action: 'open' });
  assert.deepEqual(seen.map((c) => c.headers.authorization ?? null), ['Bearer a.b.c', 'Bearer a.b.c', null, null]);
});
test('a phone that cannot give a proof sends the form without one; other calls never ask', async () => {
  const seen: Seen[] = []; let asked = 0;
  const api = createApi('https://x.test', 1, store('a.b.c', null), fake([], seen), async () => { asked++; throw new Error('unsupported'); });
  await api.call('public', 'POST', '/auth/email-code', { email: 'a@example.test' });
  assert.deepEqual(JSON.parse(seen[0]!.body!), { email: 'a@example.test' });
  assert.equal(seen[0]!.headers['x-attest'], undefined);
  await api.call('public', 'POST', '/auth/sign-in', { email: 'a@example.test', password: 'x' });
  await api.call('client', 'POST', '/bookings', {});
  assert.equal(asked, 1);
});
