import { expect, test } from '@playwright/test';
import { FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('above the breakpoint it is a centred card with no grabber', async ({ page }) => {
  await page.goto(FIXTURE);
  await mount(page);
  const sheet = page.locator('.lg-sheet');
  await expect(sheet).toHaveClass(/lg-sheet--card/);
  await expect(page.locator('.lg-sheet__grabber')).toBeHidden();
  const b = (await sheet.boundingBox())!;
  expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThan(2);
});

test('the panel sits on the right and closes with Escape', async ({ page }) => {
  await page.goto(FIXTURE);
  await mount(page, { wide: { layout: 'panel' } });
  const b = (await page.locator('.lg-sheet').boundingBox())!;
  expect(b.x + b.width).toBeGreaterThan(1260);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
});

test('crossing the breakpoint switches layout while open', async ({ page }) => {
  await page.goto(FIXTURE);
  await mount(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page);
  await expect(page.locator('.lg-sheet')).toHaveClass(/lg-sheet--bottom/);
});
