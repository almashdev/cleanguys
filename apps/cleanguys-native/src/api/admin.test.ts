import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cad, createAdminApi, jobAmount, jobRef, spaced } from './admin.ts';

type Seen = { who: string; method: string; path: string; body?: unknown };
const fake = (seen: Seen[]) => (async (who: string, method: string, path: string, body?: unknown) => { seen.push({ who, method, path, body }); return { ok: true, data: {} }; }) as never;

test('every Admin call goes as staff to its route with the name and parameters', async () => {
  const seen: Seen[] = []; const a = createAdminApi(fake(seen));
  await a.read('jobs', { status: 'paid' }); await a.act('approvePayout', { id: 'x' }); await a.version('v1');
  assert.deepEqual(seen.map((x) => `${x.who} ${x.method} ${x.path}`), ['staff POST /admin/read', 'staff POST /admin/act', 'staff POST /admin/investors/version']);
  assert.deepEqual(seen[0]!.body, { name: 'jobs', params: { status: 'paid' } });
  assert.deepEqual(seen[2]!.body, { id: 'v1' });
});

test('money, references and amounts read as on the older Admin pages', () => {
  assert.equal(cad(12.5), '$12.50'); assert.equal(cad(null), '$0.00');
  assert.equal(spaced('quote_accepted'), 'quote accepted');
  assert.equal(jobRef({ id: 'abcdef1234', job_number: null }), 'abcdef12'); assert.equal(jobRef({ id: 'x', job_number: 'CG-1' }), 'CG-1');
  assert.equal(jobAmount({ final_amount_cad: 0, quoted_amount_cad: 90 }, 'Not set'), '$90.00');
  assert.equal(jobAmount({}, 'Not set'), 'Not set');
});
