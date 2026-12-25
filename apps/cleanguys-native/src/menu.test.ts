import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findIn, groupsFor, staffGroups, staffRole, viewsFor, type Group } from './menu.ts';
import { matchLink } from './links.ts';
import { MENU, menuFor } from './api/staff.ts';

// the link and screen tables are React Native files, so the test reads them as text
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'slices');
const text = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
const links = Object.fromEntries([...text.matchAll(/'(\/[^']*)': '([A-Z]\w+)'/g)].map((m) => [m[1]!, m[2]!]));
const screens = new Set([...text.matchAll(/(?:^|[\s{,])([A-Z]\w+): (?:\{ title:|screen\()/gm)].map((m) => m[1]!));
const all = (g: Group[]) => g.flatMap((x) => x.items);

test('every page in the All tab opens a screen, for every person', () => {
  const lists = [...(['public', 'client', 'crew', 'fleet', 'investor'] as const).map((v) => groupsFor(v)), ...(['admin', 'sales', 'dispatch', 'finance'] as const).map((r) => staffGroups(r))];
  for (const it of lists.flatMap(all)) { const m = matchLink(it.href, links); assert.ok(m, `${it.href} has no link`); assert.ok(screens.has(m!.screen), `${it.href} opens ${m!.screen}, which is not a screen`); }
});
test('a staff role finds every page the site menu gives it, once, and nothing more', () => {
  for (const r of ['admin', 'sales', 'dispatch', 'finance'] as const) {
    const got = all(staffGroups(r)).map((x) => x.href).filter((h) => r !== 'admin' || !h.startsWith('/admin/')).sort();
    assert.deepEqual(got, menuFor(r).map((m) => m.href).sort());
  }
  assert.ok(!all(staffGroups('sales')).some((x) => x.href.startsWith('/admin')));
  assert.equal(MENU.length, all(staffGroups('admin')).filter((x) => !x.href.startsWith('/admin/')).length);
});
test('a person starts in their own portal and never sees one they hold no sign-in for', () => {
  assert.deepEqual(viewsFor([]), ['public']); assert.deepEqual(viewsFor(['client']), ['client', 'public']); assert.deepEqual(viewsFor(['client', 'staff']), ['staff', 'client', 'public']);
  assert.equal(staffRole(['sales', 'admin']), 'admin'); assert.equal(staffRole([]), null);
});
test('the search takes words in any order and drops empty groups', () => {
  assert.deepEqual(all(findIn(groupsFor('crew'), 'tips')).map((x) => x.href), ['/subcontractor/earnings']);
  assert.deepEqual(findIn(groupsFor('public'), 'zzz'), []); assert.equal(findIn(groupsFor('public'), ' ').length, groupsFor('public').length);
});
