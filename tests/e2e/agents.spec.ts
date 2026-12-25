import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, noOverflow, signInAs, sql } from './helpers';

// REQ-050: the Agents page for an Admin and for a staff role, an answer in words, and the runner's address closed without a key.
// The last test switches one agent on straight in the test database (no key exists, so nothing can run) and puts it back.
test('Admin sees every agent, all switched off, and cannot switch one on before its academy', async ({ page }) => {
  await signInAs(page, 'admin', '/admin/agents');
  for (const role of ['admin', 'sales', 'dispatch', 'finance']) await expect(page.getByTestId(`agent-${role}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Switch on the Sales agent' })).toBeDisabled();
  await page.setViewportSize({ width: 360, height: 780 });
  await noOverflow(page);
  await expectAccessible(page, '/admin/agents');
});

test('Sales sees the agent of the own role only', async ({ page }) => {
  await signInAs(page, 'sales', '/staff/agents');
  await expect(page.getByTestId('agent-sales')).toBeVisible();
  await expect(page.getByTestId('agent-finance')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Switch (on|off)/ })).toHaveCount(0);
  await expect(page.getByText('An Admin switches them on.')).toBeVisible();
  await page.goto('/admin/agents');
  await expect(page.getByTestId('agents')).toHaveCount(0);
});

test('the runner address answers only a key', async ({ request }) => {
  expect((await request.post('/api/agent', { data: { op: 'alive' } })).status()).toBe(401);
  const unknown = `agk_${randomBytes(32).toString('hex')}`;
  const r = await request.post('/api/agent', { data: { op: 'alive' }, headers: { authorization: `Bearer ${unknown}` } });
  expect(r.status()).toBe(401);
  expect((await r.json()).ok).toBe(false);
});

test('Sales asks an agent and cancels; a refusal is said in words', async ({ page }) => {
  sql("update app.agent_role set enabled = true where role = 'sales'");
  try {
    await signInAs(page, 'sales', '/staff/agents');
    await page.getByLabel('What should it do').fill('Which leads are quiet?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByTestId('agents').getByRole('status')).toHaveText('Sent. The agent starts within a few minutes.');
    await expect(page.getByRole('heading', { name: 'Which leads are quiet?' }).first()).toBeVisible();
    await page.setViewportSize({ width: 360, height: 780 });
    await noOverflow(page);
    const small = await page.getByTestId('agents').locator('button, select, input:not([type=hidden]), textarea, summary').evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80)));
    expect(small, 'targets under 44 px').toEqual([]);
    await expectAccessible(page, '/staff/agents with a request');
    await page.getByRole('button', { name: /^Cancel / }).first().click();
    await expect(page.getByTestId('agents').getByRole('status')).toHaveText('Cancelled.');
    sql("update app.agent_role set enabled = false where role = 'sales'");
    await page.getByLabel('What should it do').fill('Another question');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByTestId('agents').getByRole('alert')).toHaveText(/switched/i);
  } finally {
    sql("update app.agent_role set enabled = false where role = 'sales'; delete from app.agent_item where title in ('Which leads are quiet?', 'Another question')");
  }
});
