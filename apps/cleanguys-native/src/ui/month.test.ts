import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isoDay } from '@almash/kit/time';
import { clock, dayTitle, monthTitle, monthWeeks, shiftMonth, times, torontoToday, meridiem, shortDay } from './month.ts';

test('a month is whole weeks, Sunday first', () => {
  const w = monthWeeks('2026-12');
  assert.equal(w.length, 5); assert.ok(w.every((x) => x.length === 7));
  assert.deepEqual(w[0], [null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.equal(w.flat().filter(Boolean).length, 31);
  assert.equal(monthWeeks('2028-02').flat().filter(Boolean).length, 29);
});
test('months move over a year end', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01'); assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(monthTitle('2026-12'), 'December 2026'); assert.match(dayTitle('2026-12-04'), /Friday.*December 4.*2026/);
});
test('today is the day in Toronto, not in Greenwich', () => { assert.equal(torontoToday(new Date('2026-12-05T03:00:00Z')), '2026-12-04'); });
test('times: every quarter hour once, morning first, an odd time kept', () => {
  const t = times('08:10'); assert.equal(t.length, 97); assert.deepEqual(t[0], ['08:10', '8:10 a.m.']); assert.equal(t[1]![0], '06:00'); assert.equal(new Set(t.map(([v]) => v)).size, 97);
  assert.equal(times().length, 96); assert.equal(clock('00:00'), '12:00 a.m.'); assert.equal(clock('12:30'), '12:30 p.m.');
  assert.equal(shortDay('2026-12-21'), 'Mon, Dec\u00a021'); assert.equal(shortDay('2026-12-25T00:11:00Z'), 'Thu, Dec\u00a024'); assert.equal(shortDay(null), '');
  assert.equal(meridiem('Dec 24, 10:58\u202fPM'), 'Dec 24, 10:58\u00a0p.m.'); assert.equal(meridiem('Dec 24, 9:05 a.m.'), 'Dec 24, 9:05\u00a0a.m.');
});
// a moment cut to its first ten characters is the day in Greenwich: from 7 or 8 in the evening that is tomorrow
test('9 in the evening in Toronto is still that day, and no page or file cuts a moment to a day', () => {
  assert.equal(isoDay('2026-12-05T02:00:00Z'), '2026-12-04'); assert.equal(isoDay('2026-07-05T01:00:00+00:00'), '2026-07-04');
  const app = join(import.meta.dirname, '..');
  for (const dir of [app, join(app, '../../../src')]) for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (/\.tsx?$/.test(f) && !f.includes('.test.')) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /_at\)?\??\.slice\(0, ?10\)/, `${f}: use isoDay`);
  }
});
