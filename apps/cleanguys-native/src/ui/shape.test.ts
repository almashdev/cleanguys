import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shapeOf } from './shape.ts';

const e = (top: number, right: number, bottom: number, left: number) => ({ top, right, bottom, left });
test('an iPhone Duo: folded and beside another app is a phone, open is a list with its page, turned is one column', () => {
  assert.deepEqual(shapeOf(466, 678, e(0, 84, 34, 0)), { rail: false, split: false, list: 320 });
  assert.equal(shapeOf(469, 669, e(0, 0, 34, 0)).split, false);
  const open = shapeOf(951, 669, e(0, 84, 34, 0));
  assert.deepEqual([open.rail, open.split, open.list], [true, true, 324]);
  assert.deepEqual([shapeOf(669, 951, e(82, 0, 34, 0)).rail, shapeOf(669, 951, e(82, 0, 34, 0)).split], [false, false]);
});
test('an iPad has both; a phone on its side keeps the tabs below', () => {
  assert.deepEqual([shapeOf(1024, 1366, e(24, 0, 20, 0)).rail, shapeOf(1024, 1366, e(24, 0, 20, 0)).split], [false, true]);
  assert.deepEqual([shapeOf(1366, 1024, e(24, 0, 20, 0)).rail, shapeOf(1366, 1024, e(24, 0, 20, 0)).list], [true, 420]);
  assert.deepEqual([shapeOf(844, 390, e(0, 47, 21, 47)).rail, shapeOf(844, 390, e(0, 47, 21, 47)).split], [false, true]);
  assert.equal(shapeOf(390, 844, e(47, 0, 34, 0)).split, false);
});
test('a page over the tabs has no tab bar to make room for', () => { assert.equal(shapeOf(951, 669, e(0, 84, 34, 0), false).rail, false); });
