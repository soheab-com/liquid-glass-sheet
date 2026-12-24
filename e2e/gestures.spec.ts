import { expect, test } from '@playwright/test';
import { detent, drag, FIXTURE, flick, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
});

const box = async (page: import('@playwright/test').Page) => (await page.locator('.lg-sheet').boundingBox())!;

test('a flick up from medium lands at large', async ({ page }) => {
  await mount(page);
  const b = await box(page);
  await flick(page, b.x + 100, b.y + 10, -120);
  await settled(page);
  expect(await detent(page)).toBe(1);
});

test('dragging down far closes it; a non-dismissible one stretches and comes back', async ({ page }) => {
  await mount(page);
  let b = await box(page);
  await drag(page, b.x + 100, b.y + 10, 0, 400);
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  await mount(page, { dismissible: false });
  b = await box(page);
  await drag(page, b.x + 100, b.y + 10, 0, 400);
  await settled(page);
  await expect(page.locator('.lg-sheet')).toHaveCount(1);
  expect((await box(page)).y).toBeCloseTo(b.y, 0);
});

test('content-scroll-handoff: at the top, pulling down moves the sheet and mid-list scrolls', async ({ page }) => {
  await mount(page, { initial: 1, stops: 'detents' });
  const body = page.locator('.lg-sheet__body');
  await body.evaluate((e) => (e.scrollTop = 300));
  const b = await box(page);
  // Mid-list: a downward drag scrolls the content back and leaves the sheet where it is.
  await page.mouse.wheel(0, 0);
  await drag(page, b.x + 100, b.y + 300, 0, 150);
  await settled(page);
  expect(await detent(page)).toBe(1);
  await body.evaluate((e) => (e.scrollTop = 0));
  // At the top: the same drag moves the sheet down to medium.
  await drag(page, b.x + 100, b.y + 300, 0, 200);
  await settled(page);
  expect(await detent(page)).toBe(0);
});

test('resize-keeps-detent: rotating keeps the detent', async ({ page }) => {
  await mount(page, { initial: 1 });
  await page.setViewportSize({ width: 844, height: 390 });
  await settled(page);
  expect(await detent(page)).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page);
  expect(await detent(page)).toBe(1);
  const b = await box(page);
  expect(b.y).toBeLessThan(40);
});

test('swiping sideways moves to the next item', async ({ page }) => {
  await page.getByRole('button', { name: 'Swipe between items' }).click();
  await settled(page);
  const b = await box(page);
  await drag(page, b.x + 300, b.y + 200, -260, 2);
  await settled(page);
  await expect(page.locator('.lg-sheet h2')).toHaveText('Rent');
  await page.locator('.lg-sheet-peek--previous').click();
  await settled(page);
  await expect(page.locator('.lg-sheet h2')).toHaveText('Groceries');
});

test('by default it stops where it is let go, between the lowest and highest detent', async ({ page }) => {
  await mount(page);
  const b = await box(page);
  // A slow drag up by 150 px, released without a flick.
  await page.mouse.move(b.x + 100, b.y + 10);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(b.x + 100, b.y + 10 - i * 5);
  await page.waitForTimeout(200);
  await page.mouse.up();
  await settled(page);
  // The first few pixels tell a drag from a tap, so it moves a little less than the finger.
  expect(Math.abs((await box(page)).y - (b.y - 150))).toBeLessThan(15);
  // Dragged far above the top, it stops at the top.
  const now = await box(page);
  await page.mouse.move(now.x + 100, now.y + 10);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(now.x + 100, Math.max(5, now.y + 10 - i * 20));
  await page.waitForTimeout(200);
  await page.mouse.up();
  await settled(page);
  expect(await detent(page)).toBe(1);
});

test("with stops: 'detents' it settles on the nearest detent", async ({ page }) => {
  await mount(page, { stops: 'detents' });
  const b = await box(page);
  await page.mouse.move(b.x + 100, b.y + 10);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(b.x + 100, b.y + 10 - i * 3);
  await page.waitForTimeout(200);
  await page.mouse.up();
  await settled(page);
  expect((await box(page)).y).toBeCloseTo(b.y, 0);
});

test('a quick flick always goes all the way, in both stop modes', async ({ page }) => {
  for (const stops of ['anywhere', 'detents']) {
    await mount(page, { stops });
    let b = await box(page);
    // A short, fast flick up: full height, however little it travelled.
    await flick(page, b.x + 100, b.y + 10, -150, 3);
    await settled(page);
    expect(await detent(page)).toBe(1);
    b = await box(page);
    // A short, fast flick down from full height: closed.
    await flick(page, b.x + 100, b.y + 10, 150, 3);
    await expect(page.locator('.lg-sheet')).toHaveCount(0);
  }
  // One that can't be closed drops to its lowest height instead.
  await mount(page, { dismissible: false, initial: 1 });
  const b = await box(page);
  await flick(page, b.x + 100, b.y + 10, 150, 3);
  await settled(page);
  expect(await detent(page)).toBe(0);
});

test('the grabber cycles between detents', async ({ page }) => {
  await mount(page);
  const grabber = page.locator('.lg-sheet__grabber');
  await expect(grabber).toHaveAttribute('aria-expanded', 'false');
  await grabber.click();
  await settled(page);
  expect(await detent(page)).toBe(1);
  await expect(grabber).toHaveAttribute('aria-expanded', 'true');
});
