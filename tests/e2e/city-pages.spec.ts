import { expect, test } from '@playwright/test';

// REQ-068: the city pages carry real local content, and the pages that lead to them have no dead end.
test('a city page shows its homes, services, year, rules and neighbourhoods, and its button reaches the form', async ({ page, request }) => {
  await page.goto('/locations/brampton');
  for (const h of ['The homes of Brampton', 'What to know before you book in Brampton', 'The outdoor year in Brampton', 'Local rules in Brampton', 'Neighbourhoods we serve in Brampton', 'Nearby places']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByTestId('season-strip').getByRole('listitem').first()).toBeVisible();
  const rules = page.locator('section[aria-labelledby="rules"] li a');
  await expect(rules).toHaveCount(3);
  for (const r of await rules.all()) expect(new URL((await r.getAttribute('href'))!).hostname).toMatch(/brampton\.ca$/);
  // every address of the page answers, and every neighbourhood is one we serve
  const hrefs = await page.locator('main a[href^="/"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('href')!))]);
  expect(hrefs.length).toBeGreaterThan(25);
  for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
  const hood = page.locator('section[aria-labelledby="hoods"] a[href^="/in/"]');
  expect(await hood.count()).toBeGreaterThan(4);
  for (const h of await hood.evaluateAll((a) => a.map((x) => x.getAttribute('href')!))) expect(await (await request.get(h)).text(), h).toContain('is in our service area');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('link', { name: 'Get a Free Estimate in Brampton' }).click();
  await expect(page).toHaveURL(/#quote$/);
  await expect(page.getByRole('heading', { name: 'Get Your Free Estimate' })).toBeInViewport();
});

test('where we work leads to the ten city pages, and the services page button opens the quote form', async ({ page }) => {
  await page.goto('/in');
  await expect(page.locator('main a[href^="/locations/"]')).toHaveCount(10);
  await page.locator('main a[href="/locations/north-york"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('North York');
  await page.goto('/services');
  await page.locator('#services').getByRole('link', { name: 'Get a Free Estimate' }).click();
  await expect(page).toHaveURL(/\/quote$/);
  await expect(page.locator('#quote')).toBeVisible();
});
