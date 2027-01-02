import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayOpen } from './menu.ts';

test('a line of the latest activity links only where the role may go', () => {
  assert.equal(mayOpen('sales', '/admin/sites'), false);
  assert.equal(mayOpen('admin', '/admin/sites'), true);
  assert.equal(mayOpen('sales', '/staff/leads/7?tab=notes'), true);
  assert.equal(mayOpen('sales', '/staff/disputes/7'), false);
  assert.equal(mayOpen('sales', '/staff/todos'), true);
  assert.equal(mayOpen('sales', '/admin/customers/7'), false);
});
