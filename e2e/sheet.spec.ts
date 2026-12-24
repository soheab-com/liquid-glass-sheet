import { expect, test } from '@playwright/test';
import { detent, FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: false });

test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
});

test('opens at its first detent and closes with Escape', async ({ page }) => {
  await mount(page);
  const sheet = page.getByRole('dialog', { name: 'Test sheet' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('aria-modal', 'true');
  expect(await detent(page)).toBe(0);
  const top = (await sheet.boundingBox())!.y;
  expect(top).toBeGreaterThan(844 * 0.35);
  expect(top).toBeLessThan(844 * 0.5);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
});

test('resolves pixel, percentage and function detents', async ({ page }) => {
  await mount(page, {});
  await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    w.sheet.destroy();
    w.sheet = w.sheets.mountLiquidGlassSheet({
      label: 'Heights',
      content: 'Text',
      detents: [200, '50%', (viewport: number) => viewport - 100],
    });
  });
  await settled(page);
  const height = () =>
    page.evaluate(() => innerHeight - document.querySelector('.lg-sheet')!.getBoundingClientRect().top);
  expect(Math.round(await height())).toBe(200);
  await page.evaluate(() =>
    (window as unknown as { sheet: { setDetent(i: number): Promise<void> } }).sheet.setDetent(1),
  );
  expect(Math.round(await height())).toBe(422);
  await page.evaluate(() =>
    (window as unknown as { sheet: { setDetent(i: number): Promise<void> } }).sheet.setDetent(2),
  );
  expect(Math.round(await height())).toBe(744);
});

test('update-keeps-node: update() keeps focus, typed text and caret', async ({ page }) => {
  await page.evaluate(() => {
    const field = document.createElement('input');
    field.id = 'field';
    const box = document.createElement('div');
    box.append(field);
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    w.sheet = w.sheets.mountLiquidGlassSheet({ label: 'Form', detents: ['fit'], content: () => box });
  });
  await settled(page);
  await page.locator('#field').click();
  await page.keyboard.type('hello');
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => (window as unknown as { sheet: { update(): void } }).sheet.update());
  const state = await page.evaluate(() => {
    const field = document.getElementById('field') as HTMLInputElement;
    return { focused: document.activeElement === field, value: field.value, caret: field.selectionStart };
  });
  expect(state).toEqual({ focused: true, value: 'hello', caret: 4 });
});

test('interrupt-open-close: close mid-open and open mid-close resolve once', async ({ page }) => {
  const result = await page.evaluate(async () => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    const sheet = w.sheets.mountLiquidGlassSheet({ label: 'Busy', content: 'Text', open: false });
    let opens = 0;
    let closes = 0;
    const opening = sheet.open().then(() => opens++);
    await new Promise((r) => setTimeout(r, 60));
    const closing = sheet.close().then(() => closes++);
    await Promise.all([opening, closing]);
    const gone = !document.querySelector('.lg-sheet');
    const reopening = sheet.open();
    await new Promise((r) => setTimeout(r, 60));
    const closing2 = sheet.close();
    await new Promise((r) => setTimeout(r, 60));
    const turnedBack = sheet.open();
    await Promise.all([reopening, closing2, turnedBack]);
    return { opens, closes, gone, open: sheet.isOpen, present: Boolean(document.querySelector('.lg-sheet')) };
  });
  expect(result).toEqual({ opens: 1, closes: 1, gone: true, open: true, present: true });
});

test('a non-modal sheet leaves the page usable until modalFrom', async ({ page }) => {
  await mount(page, { modal: false, modalFrom: 2, detents: [120, 'medium', 'large'] });
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(false);
  await expect(page.locator('.lg-sheet')).not.toHaveAttribute('aria-modal', 'true');
  await page.evaluate(() =>
    (window as unknown as { sheet: { setDetent(i: number): Promise<void> } }).sheet.setDetent(2),
  );
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(true);
  await expect(page.locator('.lg-sheet')).toHaveAttribute('aria-modal', 'true');
});

test('focus moves in, is trapped and goes back on close', async ({ page }) => {
  const opener = page.getByRole('button', { name: 'A form' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await settled(page);
  await expect(page.locator('.lg-sheet input').first()).toBeFocused();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('.lg-sheet')!.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('a sheet on a sheet makes the lower one inert and steps it back', async ({ page }) => {
  await mount(page);
  await mount(page, {}, 5);
  const sheets = page.locator('.lg-sheet');
  await expect(sheets).toHaveCount(2);
  expect(await sheets.nth(0).evaluate((e) => (e as HTMLElement).inert)).toBe(true);
  await page.evaluate(() => (window as unknown as { sheet: { expand(): Promise<void> } }).sheet.expand());
  expect(await sheets.nth(0).evaluate((e) => (e as HTMLElement).style.transform)).toContain('scale(0.95');
});

test('the page steps back at the tallest detent and comes back on close', async ({ page }) => {
  await mount(page);
  await page.evaluate(() => (window as unknown as { sheet: { expand(): Promise<void> } }).sheet.expand());
  expect(await page.evaluate(() => document.querySelector('main')!.style.transform)).toContain('scale');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('main')!.style.transform)).toBe('');
});
