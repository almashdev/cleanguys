import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { validateMenu } from '@almash/kit/site-menu/rules';
import type { MenuItem } from '@almash/kit/site-menu';
import { MENU, SUPPLY_SIDE } from './menu.ts';

const flat = (l: MenuItem[]): MenuItem[] => l.flatMap((i) => [i, ...flat(i.children ?? [])]);

test('the menu passes the kit rules and never links the cleaner side (REQ-082)', () => assert.deepEqual(validateMenu(MENU, { forbid: SUPPLY_SIDE }), []));
test('every menu link has a page', () => {
  for (const i of flat(MENU)) assert.ok(existsSync(new URL(`../app${i.href}/page.tsx`, import.meta.url)), `${i.href} has no page`);
});
