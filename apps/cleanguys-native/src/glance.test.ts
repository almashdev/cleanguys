import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { quickItems } from '@almash/kit/native-app/glance';
import { matchLink } from './links.ts';
import { changesGlance, QUICK } from './quick.ts';

// the slices import React Native, so their link lists are read as text
const dir = new URL('./slices/', import.meta.url).pathname;
const links: Record<string, string> = {};
for (const f of readdirSync(dir)) for (const m of readFileSync(dir + f, 'utf8').matchAll(/'(\/[^']*)': '([A-Z]\w+)'/g)) links[m[1]!] = m[2]!;

test('every quick action opens a screen of the app, at most four a role', () => {
  assert.ok(Object.keys(links).length > 60);
  for (const [role, list] of QUICK) {
    assert.ok(list.length > 0 && list.length <= 4, role);
    for (const q of list) assert.ok(matchLink(q.path, links), `${role}: ${q.path}`);
  }
});
test('a crew member who is also a client gets the crew list, a visitor the public one', () => {
  assert.equal(quickItems(QUICK, ['client', 'crew'], 'ios')[0]!.params.path, '/subcontractor');
  assert.equal(quickItems(QUICK, ['staff', 'finance'], 'ios')[0]!.id, 'payments');
  assert.equal(quickItems(QUICK, [], 'android')[0]!.id, 'quote');
});
test('only the calls that move a job refresh the card', () => {
  for (const p of ['/crew/jobs/a1/status', '/crew/jobs/a1/clock', '/crew/offers/o1/reply', '/crew/offers/o1/answer']) assert.ok(changesGlance('POST', p), p);
  for (const p of ['/crew/jobs/a1/note', '/crew/glance', '/crew/jobs/a1/photo', '/account']) assert.ok(!changesGlance('POST', p), p);
});
