import { expect, type Page, test } from '@playwright/test';
import { detent, drag, FIXTURE, flick, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
});
const clip = (page: Page) => page.locator('.lg-sheet').evaluate((element) => element.style.clipPath);
const expand = (page: Page) =>
  page.evaluate(() => (window as unknown as { sheet: { expand(): Promise<void> } }).sheet.expand());
const back = (page: Page) =>
  page.evaluate(() => {
    const page =
      document.querySelector<HTMLElement>('[data-sheet-page]') ?? (document.body.firstElementChild as HTMLElement);
    return new DOMMatrix(page.style.transform || 'none').a;
  });

test('a floating sheet grows to the edges on its way up, and back again', async ({ page }) => {
  await mount(page, { float: { gap: 12, radius: 40 }, glass: { radius: '24px' } });
  const low = await clip(page);
  expect(low).toMatch(/^inset\(0(px)? 12px [\d.]+px( 12px)? round 40px( 40px 40px 40px)?\)$/);
  const text = (await page.locator('.demo-list li').first().boundingBox())!;
  const shade = (await page.locator('.lg-sheet-shade').boundingBox())!;
  expect(Math.round(shade.x)).toBe(12);
  expect(Math.round(shade.y + shade.height)).toBe(832);
  // Halfway the corners are halfway too.
  const top = (await page.locator('.lg-sheet').boundingBox())!.y;
  await page.mouse.move(195, top + 10);
  await page.mouse.down();
  await page.mouse.move(195, top - 90, { steps: 6 });
  await page.mouse.move(195, top - 150, { steps: 6 });
  const between = await clip(page);
  expect(between).not.toBe(low);
  const gap = Number(between.match(/^inset\(0(?:px)? ([\d.]+)px/)![1]);
  expect(gap).toBeGreaterThan(0.5);
  expect(gap).toBeLessThan(11.5);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expand(page);
  await settled(page);
  expect(await clip(page)).toMatch(/^inset\(0(px)?( 0(px)?)* round 24px 24px 0(px)?( 0(px)?)?\)$/);
  // What's on it never moved sideways.
  expect((await page.locator('.demo-list li').first().boundingBox())!.x).toBe(text.x);
  await page.evaluate(() =>
    (window as unknown as { sheet: { setDetent(i: number): Promise<void> } }).sheet.setDetent(0),
  );
  await settled(page);
  expect(await clip(page)).toBe(low);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet, .lg-sheet-shade')).toHaveCount(0);
});

test('float can be turned off while open, and stops on a side', async ({ page }) => {
  await mount(page, { float: true, movable: true });
  expect(await clip(page)).not.toBe('');
  await page.evaluate(() =>
    (window as unknown as { sheet: { moveTo(to: string): Promise<void> } }).sheet.moveTo('right'),
  );
  expect(await clip(page)).toBe('');
  await expect(page.locator('.lg-sheet-shade')).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { sheet: { moveTo(to: string): Promise<void> } }).sheet.moveTo('bottom'),
  );
  expect(await clip(page)).not.toBe('');
  await page.evaluate(() =>
    (window as unknown as { sheet: { setOptions(o: object): void } }).sheet.setOptions({ float: false }),
  );
  expect(await clip(page)).toBe('');
});

const positions = { detents: [120, 260, 420, 600, 'large'], stops: 'detents' };
const middle = async (page: Page) => (await page.locator('.lg-sheet').boundingBox())!.y + 10;

test('it stops at every position, and a quick flick goes all the way up or closes', async ({ page }) => {
  await mount(page, positions);
  for (const [index, height] of [
    [1, 260],
    [2, 420],
    [3, 600],
  ] as const) {
    const y = await middle(page);
    await drag(page, 195, y, 0, 844 - height + 10 - y + 12);
    await settled(page);
    expect(await detent(page)).toBe(index);
    expect(Math.round((await page.locator('.lg-sheet').boundingBox())!.y)).toBe(844 - height);
  }
  await page.evaluate(() =>
    (window as unknown as { sheet: { setDetent(i: number): Promise<void> } }).sheet.setDetent(1),
  );
  await settled(page);
  await flick(page, 195, await middle(page), -90);
  await settled(page);
  expect(await detent(page)).toBe(4);
  await flick(page, 195, await middle(page), 90);
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
});

test("with flick: 'next' it goes one position at a time", async ({ page }) => {
  await mount(page, { ...positions, flick: 'next', initial: 1 });
  await flick(page, 195, await middle(page), -90);
  await settled(page);
  expect(await detent(page)).toBe(2);
  await flick(page, 195, await middle(page), 90);
  await settled(page);
  expect(await detent(page)).toBe(1);
  await flick(page, 195, await middle(page), 90);
  await settled(page);
  expect(await detent(page)).toBe(0);
  await flick(page, 195, await middle(page), 60);
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
});

test('the page goes back from the first movement, on every side, and returns', async ({ page }) => {
  await mount(page, { stepBack: { start: 'open', scale: 0.2 }, movable: true });
  const half = await back(page);
  expect(half).toBeLessThan(0.95);
  expect(half).toBeGreaterThan(0.82);
  await expand(page);
  await settled(page);
  expect(await back(page)).toBeCloseTo(0.8, 2);
  await page.evaluate(() =>
    (window as unknown as { sheet: { moveTo(to: string): Promise<void> } }).sheet.moveTo('right'),
  );
  expect(await back(page)).toBeCloseTo(0.8, 2);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  expect(await back(page)).toBe(1);
});

test('it leans back in depth, also behind a sheet that is not modal when asked', async ({ page }) => {
  await mount(page, { modal: false, stepBack: { start: 'open', tilt: 6 } });
  const transform = await page.evaluate(
    () =>
      (document.querySelector<HTMLElement>('[data-sheet-page]') ?? (document.body.firstElementChild as HTMLElement))
        .style.transform,
  );
  expect(transform).toMatch(/perspective\(.*rotateX\(/);
  // Not asked for: a sheet that leaves the page usable leaves it in place.
  await page.evaluate(() =>
    (window as unknown as { sheet: { setOptions(o: object): void } }).sheet.setOptions({ stepBack: undefined }),
  );
  await settled(page);
  expect(await back(page)).toBe(1);
});
