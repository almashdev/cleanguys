import { expect, test } from '@playwright/test';
import { expectAccessible, noOverflow, panelFits, signInAs, unique } from './helpers';

// Kit 0.4.2 on-site search and live chat (REQ-068). The test server has no local model, so the assistant hands the chat
// to a person: the visitor sees "A team member will join soon" and staff see the chat in the inbox.
test('site search finds a service and goes to its page', async ({ page }) => {
  await page.goto('/about');
  await page.getByTestId('site-search').click();
  const dlg = page.getByTestId('site-search-dialog');
  await panelFits(page, dlg);
  await dlg.getByRole('combobox').fill('gutter');
  await dlg.getByRole('option', { name: /Gutter Cleaning/ }).first().click();
  await expect(page).toHaveURL(/\/services\/gutter-cleaning/);
});

test('live chat: a visitor writes, the chat waits for a person, staff see it', async ({ page, browser }) => {
  const msg = unique('Do you clean eavestroughs');
  await page.goto('/about');
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Chat with CleanGuys' });
  await panelFits(page, panel);
  await panel.getByLabel('Your message').fill(msg);
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByText('A team member will join soon.')).toBeVisible({ timeout: 30_000 });
  await noOverflow(page, 'chat open');
  await expectAccessible(page, 'chat open');
  const ctx = await browser.newContext();
  const staff = await ctx.newPage();
  await signInAs(staff, 'sales', '/staff/chat');
  await expect(staff.getByRole('heading', { name: 'Live chat' })).toBeVisible();
  await expect(staff.getByLabel('Chats')).toContainText('Waiting for a person', { timeout: 30_000 });
  await ctx.close();
});
