import { expect, test } from '@playwright/test';
import { settled } from '../e2e/helpers';

test.use({ viewport: { width: 390, height: 844 } });

for (const demo of ['basic', 'bar', 'peeks', 'dark', 'map']) {
  test(`glass: ${demo}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/tests/fixture.html');
    await page.click(`[data-demo="${demo}"]`);
    await settled(page);
    await expect(page).toHaveScreenshot(`${demo}.png`);
  });
}
