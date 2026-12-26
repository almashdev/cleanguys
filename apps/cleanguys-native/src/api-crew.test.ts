import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrewApi, isClock, isDay, longDay, missing, priceText, directions, photosToAdd } from './api/crew.ts';
import { slot } from './ui/month.ts';
import { enqueue, flush, MAX_QUEUED, pending, type QueueStore } from './api/crew-queue.ts';
import { guideBlocks } from './api/crew-guide.ts';

const mem = (): QueueStore & { v: string | null } => { const s = { v: null as string | null, read: async () => s.v, write: async (x: string | null) => { s.v = x; } }; return s; };

test('the crew wrappers call the crew routes with the crew role', async () => {
  const seen: Array<[string, string, string, unknown]> = []; const keys: Array<string | undefined> = [];
  const api = createCrewApi((async (who: string, m: string, p: string, b?: unknown, key?: string) => { seen.push([who, m, p, b]); keys.push(key); return { ok: true, data: {} }; }) as never);
  await api.dashboard(); await api.reply('a-1', 'decline', 'busy'); await api.file('job-photos/x/y.jpg'); await api.status('j 1', 'completed', 'k-1');
  assert.deepEqual(seen[0], ['crew', 'GET', '/crew/dashboard', undefined]);
  assert.deepEqual(seen[1], ['crew', 'POST', '/crew/offers/a-1/reply', { answer: 'decline', reason: 'busy' }]);
  assert.equal(seen[2]![2], '/crew/file?key=job-photos%2Fx%2Fy.jpg');
  assert.equal(seen[3]![2], '/crew/jobs/j%201/status');
  // a step that waited for its photos carries its key, so sent twice it is one step
  assert.deepEqual(keys, [undefined, undefined, undefined, 'k-1']);
});

test('helpers: days, clocks, prices, missing fields', () => {
  assert.equal(longDay('2026-11-20'), 'Friday, November\u00a020');
  assert.equal(longDay(null), '');
  assert.equal(slot('08:30:00', '10:00:00'), '8:30 a.m. to 10:00 a.m.'); assert.equal(slot(null, null), '');
  assert.ok(isDay('2026-12-24') && !isDay('2026-13-40') && !isDay('tomorrow'));
  assert.ok(isClock('08:00') && isClock('23:59') && !isClock('24:00') && !isClock('8:00'));
  assert.equal(priceText('120,5'), '120.5'); assert.equal(priceText('abc'), ''); assert.equal(priceText('1.234'), '');
  assert.deepEqual(missing([['a', ''], ['b', 'x'], ['c', '  ']]), ['a', 'c']);
});

test('offline queue: kept in order, a newer status replaces an older one, a full queue refuses', async () => {
  const s = mem(); const t = new Date('2026-12-07T12:00:00Z');
  assert.equal(await enqueue(s, { job: 'j1', kind: 'status', value: 'en_route', lat: null, lng: null }, t), true);
  assert.equal(await enqueue(s, { job: 'j1', kind: 'status', value: 'in_progress', lat: null, lng: null }, t), true);
  assert.equal(await enqueue(s, { job: 'j1', kind: 'clock', value: 'in', lat: 43.1, lng: -79.2 }, t), true);
  assert.deepEqual((await pending(s)).map((x) => x.value), ['in_progress', 'in']);
  for (let i = 0; i < MAX_QUEUED; i++) await enqueue(s, { job: `k${i}`, kind: 'clock', value: 'out', lat: null, lng: null }, t);
  assert.equal(await enqueue(s, { job: 'zz', kind: 'clock', value: 'out', lat: null, lng: null }, t), false);
  assert.equal((await pending(s)).length, MAX_QUEUED);
});

test('offline queue: flush sends in order, stops at no signal, drops a refused write', async () => {
  const s = mem();
  for (const v of ['a', 'b', 'c']) await enqueue(s, { job: v, kind: 'clock', value: 'in', lat: null, lng: null });
  const calls: string[] = [];
  const r1 = await flush(s, async (q) => { calls.push(q.job); return q.job === 'b' ? { ok: false, code: 'offline', error: 'No connection.' } : { ok: true }; });
  assert.deepEqual(calls, ['a', 'b']); assert.deepEqual([r1.sent, r1.left], [1, 2]);
  const r2 = await flush(s, async (q) => (q.job === 'b' ? { ok: false, code: 'refused', error: 'Not your job.' } : { ok: true }));
  assert.deepEqual([r2.sent, r2.left, r2.refused], [1, 0, ['Not your job.']]);
  assert.equal(s.v, null);
  assert.deepEqual(await pending({ read: async () => 'not json', write: async () => {} }), []);
});

test('guide html becomes blocks: steps, bullets, boxes, tables, flows, bold', () => {
  const html = '<section class="gd-task" id="x"><h2 class="gd-h2">T</h2><p class="gd-p">Press <b class="gd-ui">Save</b> &amp; go</p>'
    + '<div class="gd-stepblock"><div class="gd-stepcol"><ol class="gd-ol"><li><span class="gd-n" aria-hidden="true">1</span><div class="gd-t">One <em>two</em></div></li><li><span class="gd-n">2</span><div class="gd-t">Three</div></li></ol></div></div>'
    + '<ul class="gd-ul"><li>a</li><li>b</li></ul><aside class="gd-box gd-box--warn"><span class="gd-lbl">Watch out</span><div>Careful</div></aside>'
    + '<div class="gd-tablewrap"><table class="gd-table"><thead><tr><th scope="col">S</th><th scope="col">W</th></tr></thead><tbody><tr><td data-label="S">A</td><td>B</td></tr></tbody></table></div>'
    + '<ol class="gd-flow"><li><b>1</b><span>Apply</span><em>Send it</em></li></ol></section>';
  const b = guideBlocks(html);
  assert.deepEqual(b.map((x) => x.t), ['p', 'ol', 'ul', 'box', 'table', 'flow']);
  assert.deepEqual(b[0], { t: 'p', runs: [{ text: 'Press ' }, { text: 'Save', bold: true }, { text: ' & go' }] });
  assert.equal((b[1] as { items: unknown[] }).items.length, 2);
  assert.deepEqual((b[3] as { warn: boolean; label: string }).warn, true);
  assert.deepEqual((b[4] as { rows: unknown[][] }).rows[0]!.length, 2);
});
test('the route of a day goes through each stop in order, ten at most', () => {
  assert.equal(directions(['1 Main St, Ajax', null, '2 King St']), 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=2%20King%20St&waypoints=1%20Main%20St%2C%20Ajax');
  assert.equal((directions(Array.from({ length: 14 }, (_, i) => `stop${i}`)).match(/stop/g) ?? []).length, 10);
});
test('a finished job still takes the photo it lacks, a cancelled one takes none', () => {
  assert.deepEqual(photosToAdd({ status: 'completed', photos: [{ kind: 'before' }] } as never), ['after']);
  assert.deepEqual(photosToAdd({ status: 'cancelled', photos: [] } as never), []);
});
