import { expect, type Page } from '@playwright/test';

/** Next on the step quote form, and the step it lands on. A press within 0.4 s of a step change is ignored by the form. */
export async function nextStep(page: Page, to: 'Property' | 'Contact') {
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByTestId('quote-steps').locator('[aria-current="step"]')).toContainText(to);
  await page.waitForTimeout(450);
}
/** A real 3000 by 1500 picture, drawn by the browser itself. */
export const picture = async (page: Page) => Buffer.from(await page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 3000; c.height = 1500;
  const g = c.getContext('2d')!; g.fillStyle = '#0f766e'; g.fillRect(0, 0, 3000, 1500);
  return c.toDataURL('image/png').split(',')[1]!;
}), 'base64');
