import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { layBar, planFor, unnamed } from '@almash/kit/native-app/bar-map';
import { BAR, appPath } from './bar-map.ts';

// the slices are React Native files, so the test reads them as text (as menu.test.ts does)
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'slices');
const text = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
const links = [...text.matchAll(/'(\/[^']*)': '([A-Z]\w+)'/g)].map((m) => ({ path: m[1]!, screen: m[2]! }));
const screens = [...text.matchAll(/(?:^|[\s{,])([A-Z]\w+): (?:\{ title:|screen\()/gm)].map((m) => m[1]!);
const tabs = [...text.matchAll(/id: '(\w+)', tabs: \[([\s\S]*?)\n  \] \}/g)].flatMap((m) => [...[...m[2]!.matchAll(/\{ id: '(\w+)'/g)].map((t) => `${m[1]}:${t[1]}`), `${m[1]}:all`]);
const every = (k: string) => k !== '';

test('every tab and every page of the app has its buttons named', () => {
  assert.equal(new Set(tabs.map((t) => t.split(':')[0])).size, 6); assert.ok(tabs.length > 25 && links.length > 80);
  const alone = screens.filter((s) => !links.some((l) => l.screen === s)).map(appPath);
  assert.deepEqual(unnamed(BAR, [...tabs, ...links.map((l) => l.path.replace(/:(\w+)/g, '[$1]')), ...alone]), []);
});
test('what the old bar held is on every tab: the way to the settings, the guide, the chat, the search and the other portals', () => {
  for (const t of tabs) {
    const l = layBar(planFor(BAR, { tab: t }), every, true); const all = [...l.lead, ...l.main, ...l.more];
    for (const k of ['portals', 'settings', 'help', 'chat', ...(/^(staff|public):/.test(t) ? ['search'] : [])]) assert.ok(all.includes(k), `${t} lost ${k}`);
  }
  for (const p of links) { const l = layBar(planFor(BAR, { path: p.path }), every, false); assert.ok([...l.main, ...l.more].includes('help') && [...l.main, ...l.more].includes('chat'), p.path); }
});
test('staff, investors and a partner site never get our own line; a customer and a crew always do', () => {
  const calls = (at: Parameters<typeof planFor>[1]) => planFor(BAR, at).main.includes('call');
  for (const path of ['/staff', '/staff/leads/1', '/admin/customers', '/investor/updates', '/wl/x/quote', appPath('StaffSettings')]) assert.equal(calls({ path }), false, path);
  for (const path of ['/contact', '/account/jobs/1', '/q/abc', '/subcontractor/jobs/1', '/fleet/account']) assert.equal(calls({ path }), true, path);
  assert.equal(calls({ tab: 'staff:leads' }), false); assert.equal(calls({ tab: 'client:home' }), true);
});
