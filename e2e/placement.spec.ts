import { expect, type Page, test } from '@playwright/test';
import { drag, FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
});

const sheet = (page: Page) => page.locator('.lg-sheet');
const box = async (page: Page) => (await sheet(page).boundingBox())!;
const placement = (page: Page) =>
  page.evaluate(() => (window as unknown as { sheet: { placement: string } }).sheet.placement);
const moveTo = (page: Page, to: string) =>
  page.evaluate((to) => (window as unknown as { sheet: { moveTo(to: string): Promise<void> } }).sheet.moveTo(to), to);

for (const side of ['left', 'right'] as const) {
  test(`a sheet on the ${side} sits there on a phone, and a swipe outwards closes it`, async ({ page }) => {
    await mount(page, { placement: side });
    expect(await placement(page)).toBe(side);
    const at = await box(page);
    expect(at.height).toBeGreaterThan(800);
    // Some of the page stays in sight.
    expect(at.width).toBeLessThan(340);
    if (side === 'left') expect(at.x).toBe(10);
    else expect(at.x + at.width).toBe(380);
    await drag(page, 195, 400, side === 'left' ? -180 : 180, 5);
    await expect(sheet(page)).toHaveCount(0);
  });
}

test('without movable it gives a little inwards and comes back', async ({ page }) => {
  await mount(page, { placement: 'right' });
  const before = await box(page);
  await drag(page, 195, 400, -160, 0);
  await settled(page);
  expect(await box(page)).toEqual(before);
  expect(await placement(page)).toBe('right');
});

test('an open sheet is dragged to the other side and back, with its content and focus', async ({ page }) => {
  await mount(page, { placement: 'right', movable: true });
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.id = 'typed';
    document.querySelector('.lg-sheet__content')!.prepend(input);
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    w.moves = [];
    w.sheet.element.addEventListener('lg-sheet:placement', (event: CustomEvent) =>
      w.moves.push(event.detail.placement),
    );
  });
  await page.locator('#typed').fill('still here');
  // Halfway through, an outline shows where it would land.
  await page.mouse.move(195, 500);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(195 - i * 12, 500);
  await expect(page.locator('.lg-sheet-spot--left.lg-sheet-spot--on')).toHaveCount(1);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await settled(page);
  expect(await placement(page)).toBe('left');
  expect((await box(page)).x).toBe(10);
  await expect(page.locator('.lg-sheet-spot--on')).toHaveCount(0);
  await expect(page.locator('#typed')).toHaveValue('still here');
  // Moved from code while someone types, the field keeps its focus too.
  await page.locator('#typed').focus();
  await moveTo(page, 'right');
  await expect(page.locator('#typed')).toBeFocused();
  await moveTo(page, 'left');
  await drag(page, 195, 500, 120, 0);
  await settled(page);
  expect(await placement(page)).toBe('right');
  expect(await page.evaluate(() => (window as unknown as { moves: string[] }).moves)).toEqual([
    'left',
    'right',
    'left',
    'right',
  ]);
  // Outwards it still closes.
  await drag(page, 195, 500, 185, 0);
  await expect(sheet(page)).toHaveCount(0);
});

test('a short drag inwards puts it back', async ({ page }) => {
  await mount(page, { placement: 'right', movable: true });
  const before = await box(page);
  await drag(page, 195, 500, -40, 0);
  await settled(page);
  expect(await box(page)).toEqual(before);
});

test('up and down still scrolls a sheet along a side', async ({ page }) => {
  await mount(page, { placement: 'right', movable: true });
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.locator('.lg-sheet__body').evaluate((body) => body.scrollTop)).toBeGreaterThan(200);
  expect(await placement(page)).toBe('right');
});

test('in the middle, and from there to every place', async ({ page }) => {
  await mount(page, { placement: 'center', movable: true, size: '300px' }, 4);
  const at = await box(page);
  expect(at.width).toBe(300);
  expect(Math.abs(at.x + 150 - 195)).toBeLessThan(1);
  expect(Math.abs(at.y + at.height / 2 - 422)).toBeLessThan(2);
  for (const [to, dx, dy] of [
    ['left', -110, 0],
    ['center', 110, 0],
    ['right', 110, 0],
    ['center', -110, 0],
    ['bottom', 0, 260],
  ] as const) {
    const grabber = (await page.locator('.lg-sheet__grabber').boundingBox())!;
    await drag(page, grabber.x + grabber.width / 2, grabber.y + grabber.height / 2, dx, dy);
    await settled(page);
    expect(await placement(page)).toBe(to);
  }
  const low = await box(page);
  expect(low.y).toBeGreaterThan(300);
  expect(low.x).toBe(0);
  // Along the bottom it can be made taller again, and carried off sideways by its grabber.
  await drag(page, 195, low.y + 10, 150, 0);
  await settled(page);
  expect(await placement(page)).toBe('right');
});

test('only the places in the list', async ({ page }) => {
  await mount(page, { placement: 'left', movable: ['left', 'center'] });
  await drag(page, 195, 500, 250, 0);
  await settled(page);
  expect(await placement(page)).toBe('center');
});

test('the grabber moves it for people who cannot drag', async ({ page }) => {
  await mount(page, { placement: 'right', movable: true });
  const grabber = page.getByRole('button', { name: 'Move to the left' });
  await grabber.click();
  await settled(page);
  expect(await placement(page)).toBe('left');
  await page.getByRole('button', { name: 'Move to the right' }).press('ArrowRight');
  await settled(page);
  expect(await placement(page)).toBe('right');
});

test('moveTo from code, also before it opens, and caught halfway', async ({ page }) => {
  await mount(page, { placement: 'left' });
  await moveTo(page, 'right');
  expect((await box(page)).x + (await box(page)).width).toBe(380);
  await moveTo(page, 'bottom');
  await expect(sheet(page)).toHaveClass(/lg-sheet--bottom/);
  // Turned around in the middle of a move, it ends where it was last sent, and nothing is left behind.
  await page.evaluate(() => {
    const { sheet } = window as unknown as { sheet: { moveTo(to: string): Promise<void> } };
    void sheet.moveTo('left');
    return new Promise((done) => setTimeout(done, 90)).then(() => sheet.moveTo('right'));
  });
  expect(await placement(page)).toBe('right');
  expect(await sheet(page).evaluate((element) => element.style.transform)).toBe('translate3d(0px, 0px, 0px)');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet, .lg-sheet-spot, .lg-sheet-backdrop')).toHaveCount(0);
});

test('moved to the bottom on a wide screen it stays there', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await mount(page, { placement: 'right', movable: ['right', 'bottom'] });
  await moveTo(page, 'bottom');
  await expect(sheet(page)).toHaveClass(/lg-sheet--bottom/);
  await page.setViewportSize({ width: 1100, height: 800 });
  await settled(page);
  await expect(sheet(page)).toHaveClass(/lg-sheet--bottom/);
});

test('a second Escape right after the first closes the sheet below', async ({ page }) => {
  await mount(page);
  await mount(page, {}, 5);
  await expect(sheet(page)).toHaveCount(2);
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
  });
  await expect(sheet(page)).toHaveCount(0);
});
