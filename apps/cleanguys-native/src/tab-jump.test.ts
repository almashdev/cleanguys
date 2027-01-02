import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpToTab, onTabJump, setTabPaths, takeTab } from './tab-jump.ts';

test('a link that names a tab switches to it, once', () => {
  setTabPaths(['/account', '/subcontractor/jobs']);
  let told = 0; const off = onTabJump(() => { told++; });
  assert.equal(jumpToTab('/subcontractor/jobs#top'), true);
  assert.equal(told, 1);
  assert.equal(takeTab(), '/subcontractor/jobs');
  assert.equal(takeTab(), null);
  off();
});
test('a page that is no tab, or has a query, opens as its own page', () => {
  setTabPaths(['/account', '/quote']);
  assert.equal(jumpToTab('/account/jobs/abc'), false);
  assert.equal(jumpToTab('/quote?service=gutter-cleaning'), false);
  assert.equal(takeTab(), null);
});
test('the start address never switches portal', () => {
  setTabPaths(['/', '/account']);
  assert.equal(jumpToTab('/'), false);
  assert.equal(takeTab(), null);
});
