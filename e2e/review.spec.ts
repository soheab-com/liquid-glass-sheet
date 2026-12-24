import { expect, test } from '@playwright/test';
import { FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

// biome-ignore lint/suspicious/noExplicitAny: test hook
type W = any;

test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
});

test('close() during a drag closes the sheet and resolves', async ({ page }) => {
  await mount(page);
  const b = (await page.locator('.lg-sheet').boundingBox())!;
  await page.mouse.move(b.x + 100, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 100, b.y - 40);
  const closed = page.evaluate(() => (window as W).sheet.close().then(() => 'resolved'));
  await page.mouse.move(b.x + 100, b.y - 80);
  await page.mouse.up();
  expect(await closed).toBe('resolved');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
});

test('setOptions while open keeps a focused field focused', async ({ page }) => {
  await page.evaluate(() => {
    const field = document.createElement('input');
    field.id = 'field';
    (window as W).sheet = (window as W).sheets.mountLiquidGlassSheet({
      label: 'Form',
      content: field,
      bar: { title: 'One' },
    });
  });
  await settled(page);
  await page.locator('#field').click();
  await page.keyboard.type('abc');
  await page.evaluate(() => (window as W).sheet.setOptions({ className: 'other', glass: { blur: 10 } }));
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
  await page.evaluate(() => (window as W).sheet.setOptions({ bar: { title: 'Two' } }));
  await expect(page.locator('.lg-sheet__title')).toHaveText('Two');
  await expect(page.locator('.lg-sheet__bar')).toHaveCount(1);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
});

test('removing detents while open keeps the sheet open at the tallest one left', async ({ page }) => {
  await mount(page, { initial: 1 });
  await page.evaluate(() => (window as W).sheet.setOptions({ detents: ['medium'] }));
  await settled(page);
  expect(await page.evaluate(() => (window as W).sheet.detent)).toBe(0);
  const top = (await page.locator('.lg-sheet').boundingBox())!.y;
  expect(top).toBeLessThan(844 * 0.6);
});

test('a sheet in a container leaves the rest of the page alone', async ({ page }) => {
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'box';
    box.style.cssText = 'position: relative; overflow: hidden; height: 500px;';
    box.innerHTML = '<p id="inside">Inside</p>';
    document.body.prepend(box);
    (window as W).sheet = (window as W).sheets.mountLiquidGlassSheet({ label: 'Boxed', content: 'Hi', container: box });
  });
  await settled(page);
  const state = await page.evaluate(() => ({
    mainInert: document.querySelector('main')!.inert,
    insideInert: (document.getElementById('inside') as HTMLElement).inert,
    bodyPosition: document.body.style.position,
    mainTransform: document.querySelector('main')!.style.transform,
  }));
  expect(state).toEqual({ mainInert: false, insideInert: true, bodyPosition: '', mainTransform: '' });
});

test('closing during a swipe glide leaves swiping working', async ({ page }) => {
  await page.getByRole('button', { name: 'Swipe between items' }).click();
  await settled(page);
  await page.locator('.lg-sheet-peek--next').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  await page.getByRole('button', { name: 'Swipe between items' }).click();
  await settled(page);
  await page.locator('.lg-sheet-peek--next').click();
  await settled(page);
  const name = await page.locator('.lg-sheet h2').textContent();
  expect(['Rent', 'Gym']).toContain(name);
});
