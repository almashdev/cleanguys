import { expect, test } from '@playwright/test';
import { labelsInButtons, noOverflow, panelFits, signInAs, sql } from './helpers';

// Ported from CarmaCars Release 46 ("on mobile the text goes off the sides"). At 375 and 320 px: every staff and admin
// page of each role has no sideways scroll and the top row's labels stay inside their buttons; the prize game's panel
// opens inside the screen with nothing past either side. Phone project only (the widths are the point).
const isPhone = () => test.info().project.name.includes('phone');
const PAGES = {
  admin: ['/staff', '/staff/live', '/staff/unanswered', '/staff/messages', '/staff/search', '/staff/kpis', '/staff/incidents', '/staff/check-ins', '/staff/reviews', '/staff/todos', '/staff/alerts', '/staff/leads', '/staff/visitors', '/staff/games', '/staff/quotes', '/staff/jobs', '/staff/schedule', '/staff/tips', '/staff/payments', '/staff/approvals', '/staff/promos', '/staff/guide', '/staff/academy', '/staff/subcontractors', '/staff/payouts', '/staff/accounting', '/staff/listings', '/staff/disputes', '/staff/data-checks', '/staff/work-chats', '/admin/staff-access', '/admin', '/admin/jobs', '/admin/sites', '/admin/settings', '/admin/logs', '/admin/audit', '/admin/academy', '/admin/deck'],
  sales: ['/staff', '/staff/live', '/staff/unanswered', '/staff/messages', '/staff/search', '/staff/kpis', '/staff/reviews', '/staff/listings', '/staff/data-checks', '/staff/work-chats', '/staff/todos', '/staff/alerts', '/staff/leads', '/staff/visitors', '/staff/games', '/staff/quotes', '/staff/jobs', '/staff/schedule', '/staff/tips', '/staff/subcontractors', '/staff/guide', '/staff/academy'],
  dispatch: ['/staff', '/staff/live', '/staff/unanswered', '/staff/messages', '/staff/search', '/staff/incidents', '/staff/check-ins', '/staff/reviews', '/staff/listings', '/staff/data-checks', '/staff/work-chats', '/staff/todos', '/staff/alerts', '/staff/jobs', '/staff/schedule', '/staff/tips', '/staff/subcontractors', '/staff/guide', '/staff/academy'],
  finance: ['/staff', '/staff/live', '/staff/search', '/staff/kpis', '/staff/disputes', '/staff/data-checks', '/staff/work-chats', '/staff/todos', '/staff/alerts', '/staff/jobs', '/staff/schedule', '/staff/tips', '/staff/subcontractors', '/staff/payments', '/staff/approvals', '/staff/payouts', '/staff/accounting', '/staff/guide', '/staff/academy']
} as const;

for (const role of Object.keys(PAGES) as Array<keyof typeof PAGES>) {
  test(`${role}: every portal page fits 375 and 320 with the labels inside their buttons`, async ({ page }) => {
    test.skip(!isPhone(), 'phone widths only');
    test.setTimeout(120_000);
    await signInAs(page, role);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of PAGES[role]) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await noOverflow(page, `${path} at ${width}`);
        await labelsInButtons(page);
      }
    }
  });
}

test('the prize game panel fits 375 and 320', async ({ page }) => {
  test.skip(!isPhone(), 'phone widths only');
  test.setTimeout(90_000);
  sql(`update app.settings set value = '["dice"]' where key = 'game_kinds'`);
  try {
    await page.addInitScript(() => {
      localStorage.setItem('cg_games_e2e', '1');
      localStorage.setItem('cg_games_e2e_cfg', JSON.stringify({ car_pages: 0, seconds: 1, exit: false }));
      localStorage.setItem('cg_cookies', 'essential');
    });
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/');
      const card = page.getByTestId('game');
      await expect(card).toBeVisible({ timeout: 20_000 });
      const open = page.getByTestId('game-open');
      if (await open.isVisible().catch(() => false)) await open.click();
      await panelFits(page, card);
      await noOverflow(page, `/ at ${width}`);
      await page.evaluate(() => sessionStorage.clear());
    }
  } finally {
    sql(`update app.settings set value = '["wheel","scratch","blackjack","cups","plinko","pack","coin","dice","slots","drop","mystery"]' where key = 'game_kinds'`);
  }
});
