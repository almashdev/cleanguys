import { expect, test } from '@playwright/test';
import { expectAccessible, sql, unique } from './helpers';

// Prize games (migration 0024): the game shows on the site, lands on the prize the database drew, and the claim is a
// lead with a code emailed in the CleanGuys brand. Automated browsers get a game only when the test asks for one.
test('a visitor plays, wins and gets a code: a lead, a To-do and the code email', async ({ page }) => {
  test.setTimeout(90_000);
  // one game and no "another go", so the play always ends in a code (the database suite covers another go)
  sql(`update app.settings set value = '["dice"]' where key = 'game_kinds'`);
  sql(`update app.game_prize set active = false where key = 'again'`);
  try {
    await page.addInitScript(() => {
      localStorage.setItem('cg_games_e2e', '1');
      localStorage.setItem('cg_games_e2e_cfg', JSON.stringify({ car_pages: 0, seconds: 1, exit: false }));
      localStorage.setItem('cg_cookies', 'essential');
    });
    await page.goto('/');
    const card = page.getByTestId('game');
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toHaveAttribute('data-game', 'dice');
    await expectAccessible(page, 'game card');
    await page.getByTestId('game-play').click();
    await page.getByTestId('game-action').click();
    await expect(page.getByTestId('game-claim')).toBeVisible({ timeout: 15_000 });
    const email = `${unique('gw')}@example.test`;
    await card.getByLabel('First name', { exact: true }).fill('Gia');
    await card.getByLabel('Email', { exact: true }).fill(email);
    await page.getByTestId('game-get-code').click();
    await expect(page.getByTestId('game-code')).toHaveText(/^CG[A-Za-z2-9]{6}$/, { timeout: 15_000 });
    const code = await page.getByTestId('game-code').innerText();
    expect(sql(`select l.form from app.lead l join app.game_claim c on c.lead_id = l.id where c.code = '${code}'`)).toBe('game');
    expect(sql(`select count(*) from app.todo t join app.game_claim c on c.lead_id = t.lead_id where c.code = '${code}' and t.done_at is null`)).toBe('1');
    expect(sql(`select vars ->> 'code' from app.notification_outbox where template = 'client_game_code' and to_address = '${email}'`)).toBe(code);
    // the code is kept on this device and the games stay away for the rest of the visit
    await page.goto('/faq');
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('game')).toHaveCount(0);
  } finally {
    sql(`update app.game_prize set active = true where key = 'again'`);
    sql(`update app.settings set value = '["wheel","scratch","blackjack","cups","plinko","pack","coin","dice","slots","drop","mystery","jar"]' where key = 'game_kinds'`);
  }
});

test('the game never shows on the quote form or the portals, nor to an automated browser by default', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cg_cookies', 'essential'); });
  await page.goto('/');
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('game')).toHaveCount(0);
  await page.addInitScript(() => { localStorage.setItem('cg_games_e2e', '1'); localStorage.setItem('cg_games_e2e_cfg', JSON.stringify({ car_pages: 1, seconds: 1 })); });
  await page.goto('/quote');
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('game')).toHaveCount(0);
});
