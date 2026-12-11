import { test } from 'node:test';
import assert from 'node:assert/strict';
import { can, createStaffApi, dollars, longDay, menuFor, missing, shift } from './staff.ts';

type Seen = { who: string; method: string; path: string; body?: unknown };
const fake = (seen: Seen[]) => (async (who: string, method: string, path: string, body?: unknown) => { seen.push({ who, method, path, body }); return { ok: true, data: {} }; }) as never;

test('sign-in steps go without a token; everything else as staff', async () => {
  const seen: Seen[] = []; const s = createStaffApi(fake(seen));
  await s.begin('a@example.test', 'pw'); await s.finish('flow', '123456', 'iPhone');
  await s.me(); await s.read('jobs', { filter: 'open' }); await s.act('claimLead', { id: 'x' }); await s.signOut();
  assert.deepEqual(seen.map((x) => `${x.who} ${x.method} ${x.path}`), ['public POST /staff/auth/begin', 'public POST /staff/auth/finish', 'staff GET /staff/me', 'staff POST /staff/read', 'staff POST /staff/act', 'staff POST /staff/sign-out']);
  assert.deepEqual(seen[3]!.body, { name: 'jobs', params: { filter: 'open' } });
  assert.deepEqual(seen[1]!.body, { flow: 'flow', code: '123456', device: 'iPhone' });
});

test('the menu follows the site: roles see their pages, Admin every page', () => {
  assert.ok(menuFor('finance').some((m) => m.href === '/staff/accounting'));
  assert.ok(!menuFor('sales').some((m) => m.href === '/staff/accounting'));
  assert.ok(!menuFor('dispatch').some((m) => m.href === '/staff/promos'));
  assert.equal(menuFor('admin').length, 35);
  assert.deepEqual(menuFor(null).map((m) => m.href).slice(0, 3), ['/staff', '/staff/todos', '/staff/live']);
  assert.ok(can('admin', 'finance')); assert.ok(can('finance', 'dispatch', 'finance')); assert.ok(!can('sales', 'finance')); assert.ok(!can(null, 'sales'));
});

test('money, days and missing fields read as on the site', () => {
  assert.equal(dollars(113000), '$1,130.00'); assert.equal(dollars(null), '$0.00');
  assert.equal(longDay('2026-11-20'), 'Friday, November 20'); assert.equal(longDay('soon'), '');
  assert.equal(shift('2026-12-30', 7), '2027-01-06');
  assert.deepEqual(missing([['amount', 'the amount'], ['reason', 'the reason']], { amount: '5', reason: ' ' }), ['the reason']);
});
