import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startRun, sync, next, flowsFor, type Flow } from '@almash/kit/guide-me';
import { GuideRegistry, isTap, pathFor, probeOf, scrollOffset } from './guide-core.ts';

const links = { '/account': 'ClientHome', '/account/jobs/:id': 'ClientJob', '/get/*': 'GetPage', '/staff/quotes/:id': 'StaffQuote' };
const flow: Flow = { id: 'f', title: 'Check', summary: 's', who: ['client'], start: '/account', steps: [
  { id: 'open', target: 'client-job-open', text: 'Press a job.', on: '/account', done: { route: '/account/jobs/*' } },
  { id: 'read', text: 'Read it.', on: '/account/jobs/*' }
] };

test('a pushed screen is its link pattern filled in; a tab says where it is', () => {
  assert.equal(pathFor({ name: 'Page', params: { screen: 'ClientJob', params: { id: 'a b' } } }, links, '/account'), '/account/jobs/a%20b');
  assert.equal(pathFor({ name: 'Page', params: { screen: 'GetPage', params: { rest: 'x/y' } } }, links, null), '/get/x/y');
  assert.equal(pathFor({ name: 'Home' }, links, '/account'), '/account');
  assert.equal(pathFor({ name: 'Home' }, links, null), '/');
  assert.equal(pathFor({ name: 'Page', params: { screen: 'ClientJob', params: {} } }, links, null), '');
  assert.equal(pathFor({ name: 'Page', params: { screen: 'Nope' } }, links, null), '');
  assert.equal(pathFor(undefined, links, null), '/');
});
test('the registry sees elements come and go, reads values and counts a tap once', () => {
  const r = new GuideRegistry(); let n = 0; r.subscribe(() => { n++; });
  const a = r.add('job-open', { page: '/staff/jobs' }); const b = r.add('job-open', { page: '/staff/jobs' });
  assert.equal(r.has('job-open'), true); assert.equal(r.homePage(), '/staff/jobs');
  a.remove(); assert.equal(r.has('job-open'), true); b.remove(); assert.equal(r.has('job-open'), false); assert.equal(r.homePage(), null);
  const f = r.add('notes', { page: '/account/request', value: '' }); const before = n;
  f.set({ value: '' }); assert.equal(n, before);
  f.set({ value: 'gate code' }); assert.equal(probeOf(r, '/account/request').value('notes'), 'gate code');
  r.click('send'); r.click('send'); assert.equal(probeOf(r, '').clicked('send'), true); assert.equal(n, before + 2);
});
test('the engine walks a step when the screen turns to the path the step waits for', () => {
  const r = new GuideRegistry(); const h = r.add('client-job-open', { page: '/account' });
  const run = startRun(flow, 'account', '', 0);
  let o = sync(flow, run, probeOf(r, '/account')); assert.equal(o.kind, 'step'); assert.equal(o.run.index, 0);
  h.remove();
  o = sync(flow, o.run, probeOf(r, '/account/jobs/abc')); assert.equal(o.kind, 'step'); assert.equal(o.run.index, 1);
  o = next(flow, o.run, probeOf(r, '/account/jobs/abc')); assert.equal(o.kind, 'completed');
});
test('a client sees the client flows and no staff flows', () => {
  const staff: Flow = { ...flow, id: 'g', who: ['admin', 'sales'] };
  assert.deepEqual(flowsFor([flow, staff], { admin: false, functions: [], people: 'client' }).map((x) => x.id), ['f']);
  assert.deepEqual(flowsFor([flow, staff], { admin: true, functions: ['admin'], people: null }).map((x) => x.id), ['g']);
});
test('a drag is not a tap', () => { assert.equal(isTap({ x: 0, y: 0 }, { x: 3, y: 4 }), true); assert.equal(isTap({ x: 0, y: 0 }, { x: 0, y: 40 }), false); });
test('a target below the view scrolls it into the middle, above it back up, and one in view stays', () => {
  const view = { y: 100, h: 600 };
  assert.equal(scrollOffset({ target: { y: 900, h: 60 }, view, offset: 0 }), 530);
  assert.equal(scrollOffset({ target: { y: 20, h: 60 }, view, offset: 800 }), 450);
  assert.equal(scrollOffset({ target: { y: 300, h: 60 }, view, offset: 120 }), null);
});
test('the scroll stays inside the content and a target taller than the view shows its top', () => {
  const view = { y: 100, h: 600 };
  assert.equal(scrollOffset({ target: { y: 900, h: 60 }, view, offset: 0, content: 800 }), 200);
  assert.equal(scrollOffset({ target: { y: -500, h: 60 }, view, offset: 300 }), 0);
  assert.equal(scrollOffset({ target: { y: 1000, h: 800 }, view, offset: 50 }), 926);
  assert.equal(scrollOffset({ target: { y: 124, h: 800 }, view, offset: 50 }), null);
  assert.equal(scrollOffset({ target: { y: 900, h: 60 }, view, offset: 200, content: 800 }), null);
});
test('the registry names the scroller of a target and forgets it when it goes', () => {
  const r = new GuideRegistry(); const id = r.newScrollId(); const s = r.addScroll(id, { ok: 1 });
  r.add('field', { scroll: id }); s.set({ y: 40, content: 900 });
  assert.deepEqual(r.scrollOf(r.first('field')!.scroll), { handle: { ok: 1 }, y: 40, content: 900 });
  s.remove(); assert.equal(r.scrollOf(id), null); assert.equal(r.scrollOf(null), null);
});
test('under the bar of an iPhone the free part of the view starts lower, and the first place is that far above 0', () => {
  const view = { y: 0, h: 800 };
  assert.equal(scrollOffset({ target: { y: 60, h: 40 }, view, offset: 0, content: 2000 }), null);
  assert.equal(scrollOffset({ target: { y: 60, h: 40 }, view, offset: 0, content: 2000, top: 120 }), -120);
  const r = new GuideRegistry(); let at = 5; r.addScroll(1, null, () => at); at = 70; assert.equal(r.scrollOf(1)?.y, 70);
});
