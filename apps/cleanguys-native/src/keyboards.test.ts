import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The iPhone's number keys have no colon and no dash: a time or a date typed into such a field can never be finished (crew working
// hours and the insurance expiry day were like that). A day and a time are chosen with DateField and TimeField. A price or a count
// gets the number keys, never the letters.
const dir = path.dirname(fileURLToPath(import.meta.url));
const fields = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).flatMap((f) => {
  const s = readFileSync(path.join(dir, f), 'utf8');
  return [...s.matchAll(/<Field\b/g)].map((m) => {
    let i = m.index, depth = 0; while (i < s.length && !(depth === 0 && s.startsWith('/>', i))) { if (s[i] === '{') depth++; else if (s[i] === '}') depth--; i++; }
    return { at: `${f}:${s.slice(0, m.index).split('\n').length}`, text: s.slice(m.index, i) };
  });
});
const numberKeys = /keyboardType="(number|decimal)-pad"|inputMode="(numeric|decimal)"/;

test('no field with number keys asks for a colon or a dash', () => {
  assert.ok(fields.length > 50, `only ${fields.length} fields were read`);
  assert.deepEqual(fields.filter((f) => numberKeys.test(f.text) && /placeholder="[^"]*[:-][^"]*"/.test(f.text)).map((f) => f.at), []);
});
test('a price or a count has number keys', () => {
  assert.deepEqual(fields.filter((f) => /label=(?:"|\{`)[^"`]*(\(\$\)|quantity|amount|how many|number of|years in)/i.test(f.text) && !numberKeys.test(f.text)).map((f) => f.at), []);
});
test('one tap works while the keyboard is up, on every page and list', () => {
  for (const f of ['ui/pull-list.tsx', 'guide-scroll.tsx']) assert.match(readFileSync(path.join(dir, f), 'utf8'), /keyboardShouldPersistTaps: 'handled', \.\.\.props/, f);
  const bare = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).flatMap((f) => [...readFileSync(path.join(dir, f), 'utf8').matchAll(/<(?:Animated\.)?(?:ScrollView|FlatList|SectionList)\s(?!\{\.\.\.)[^\n]*/g)].filter((m) => !m[0].includes('keyboardShouldPersistTaps')).map((m) => `${f}: ${m[0].slice(0, 80)}`));
  assert.deepEqual(bare, []);
});
