import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ADMIN_TOP, TOP_MAX, topCurrent } from './admin-top.ts'

const sidebar = readFileSync(new URL('../components/admin/sidebar.tsx', import.meta.url), 'utf8')

test('the top bar has 2 to 4 direct buttons, each with a label and an admin address', () => {
  assert.ok(ADMIN_TOP.length >= 2 && ADMIN_TOP.length <= TOP_MAX)
  for (const l of ADMIN_TOP) assert.ok(l.label && l.href.startsWith('/admin'), l.href)
})

test('every direct button is also in the admin menu', () => {
  for (const l of ADMIN_TOP) assert.ok(sidebar.includes(`href: '${l.href}'`), l.href)
})

test('the current button: the most specific address, the home only exactly', () => {
  assert.equal(topCurrent(ADMIN_TOP, '/admin')?.label, 'Dashboard')
  assert.equal(topCurrent(ADMIN_TOP, '/admin/jobs/12')?.label, 'Jobs')
  assert.equal(topCurrent(ADMIN_TOP, '/admin/fleets'), null)
})

test('the full sidebar is hidden on a phone and Log out is on the phone top bar', () => {
  assert.match(sidebar, /hidden md:flex/)
  const bar = sidebar.slice(sidebar.indexOf('export function AdminTopBar'))
  assert.match(bar, /Log out/)
})
