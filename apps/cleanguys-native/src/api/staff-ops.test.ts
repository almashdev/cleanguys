import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allAnswered, bps, chance, createStaffOpsApi, daysWords, endingWords, label, BUG_STATUS, passedCount, seesField, telUrl, type CompanyDoc, type Prize } from './staff-ops.ts';

type Seen = { who: string; method: string; path: string; body?: unknown };
const fake = (seen: Seen[]) => (async (who: string, method: string, path: string, body?: unknown) => { seen.push({ who, method, path, body }); return { ok: true, data: {} }; }) as never;

test('every call is a staff call on its own route', async () => {
  const seen: Seen[] = []; const a = createStaffOpsApi(fake(seen));
  await a.read('messages', { id: 'x' }); await a.act('closeTodo', { id: 'x' }); await a.chat({ action: 'inbox' }); await a.academy({ op: 'home' }); await a.bugs({ op: 'list' }); await a.docs({ op: 'file', id: 'x' });
  assert.deepEqual(seen.map((x) => `${x.who} ${x.method} ${x.path}`), ['staff POST /staff/ops/read', 'staff POST /staff/ops/act', 'staff POST /staff/ops/chat', 'staff POST /staff/ops/academy', 'staff POST /staff/ops/bugs', 'staff POST /staff/ops/docs']);
  assert.deepEqual(seen[0]!.body, { name: 'messages', params: { id: 'x' } });
  assert.deepEqual(seen[1]!.body, { name: 'closeTodo', params: { id: 'x' } });
});

test('score and day words read as on the site', () => {
  assert.equal(bps(8000), '80%'); assert.equal(bps(null), ''); assert.equal(bps(7549), '75%');
  assert.equal(daysWords(-3), 'ended 3 days ago'); assert.equal(daysWords(0), 'today'); assert.equal(daysWords(12), '12 days left'); assert.equal(daysWords(null), '');
  assert.equal(label(BUG_STATUS, 'wont_fix'), "Won't fix"); assert.equal(label(BUG_STATUS, 'other'), 'other');
});

test('the quiz sends only when every question has an answer', () => {
  assert.ok(allAnswered([0, 2, 1], 3)); assert.ok(!allAnswered([0, null, 1], 3)); assert.ok(!allAnswered([0], 3)); assert.ok(allAnswered([], 0));
  assert.equal(passedCount([{ status: 'passed' }, { status: 'open' }, { status: 'passed' }]), 2);
});

test('the phone link keeps digits and a plus', () => { assert.equal(telUrl('+1 (555) 010-0123'), 'tel:+15550100123'); });

test('the ending banner counts live documents within 30 days', () => {
  const d = (o: Partial<CompanyDoc>) => ({ id: 'i', kind: 'other', title: 'Lease', notes: null, expires_on: null, archived: false, version: 1, days_left: 40, current: null, history: [], ...o }) as CompanyDoc;
  assert.equal(endingWords([d({})]), '');
  assert.equal(endingWords([d({ days_left: 5 })]), 'One document ends within 30 days: Lease.');
  assert.equal(endingWords([d({ days_left: 5 }), d({ title: 'WSIB', days_left: -1 }), d({ days_left: 1, archived: true })]), '2 documents end within 30 days: Lease, WSIB.');
});

test('roles and prize chances follow the site', () => {
  assert.ok(seesField('sales')); assert.ok(!seesField('finance')); assert.ok(!seesField(null));
  const p = (weight: number, active = true) => ({ key: 'k', label: 'l', short: 's', weight, active, replay: false, rare: false }) as Prize;
  const all = [p(1), p(3), p(6, false)];
  assert.equal(chance(all[1]!, all), 75); assert.equal(chance(all[2]!, all), null);
});
