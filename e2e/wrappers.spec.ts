import { expect, test } from '@playwright/test';
import { settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

// biome-ignore lint/suspicious/noExplicitAny: test hook
type Fixture = any;

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/wrappers.html');
});

test('React, Vue and the custom element render their children into a sheet', async ({ page }) => {
  await page.evaluate(() => (window as Fixture).fixture.openReact(true));
  await settled(page);
  await expect(page.getByRole('dialog', { name: 'React sheet' })).toContainText('From React');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.evaluate(() => (window as Fixture).fixture.openVue(true));
  await settled(page);
  await expect(page.getByRole('dialog', { name: 'Vue sheet' })).toContainText('From Vue');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.evaluate(() => document.getElementById('element')!.setAttribute('open', ''));
  await settled(page);
  await expect(page.getByRole('dialog', { name: 'Element sheet' })).toContainText('From the custom element');
  await page.keyboard.press('Escape');
  await expect(page.locator('#element')).not.toHaveAttribute('open');
});

test('destroy-cleans-up: nothing is left on the page', async ({ page }) => {
  await page.evaluate(async () => {
    const f = (window as Fixture).fixture;
    const lower = f.mountLiquidGlassSheet({ label: 'Lower', content: 'Lower' });
    f.mountLiquidGlassSheet({ label: 'Upper', content: 'Upper', detents: ['large'] });
    await new Promise((r) => setTimeout(r, 100));
    lower.destroy();
    f.openReact(true);
    await new Promise((r) => setTimeout(r, 30));
    f.unmountReact();
    f.openVue(true);
    await new Promise((r) => setTimeout(r, 30));
    f.unmountVue();
    document.getElementById('element')!.remove();
  });
  await page.evaluate(() => {
    for (const d of document.querySelectorAll('.lg-sheet'))
      (d as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  const leftovers = await page.evaluate(() => ({
    layers: document.querySelectorAll('.lg-sheet-layer').length,
    inert: document.querySelectorAll('[inert]').length,
    transform: document.querySelector('main')!.style.transform,
    bodyPosition: document.body.style.position,
  }));
  expect(leftovers).toEqual({ layers: 0, inert: 0, transform: '', bodyPosition: '' });
});

test('React updates changed options and reads the latest placement callback', async ({ page }) => {
  await page.evaluate(() => (window as Fixture).fixture.openReact(true));
  await expect(page.getByRole('dialog', { name: 'React sheet' })).toBeVisible();
  const updates = () => page.evaluate(() => (window as Fixture).fixture.reactOptionsUpdates());
  const before = await updates();
  await page.evaluate(() => (window as Fixture).fixture.changeReactOptions());
  const dialog = page.getByRole('dialog', { name: 'Updated sheet' });
  await expect(dialog).toContainText('New title');
  await expect(dialog).toHaveCSS('color-scheme', 'dark');
  expect(await updates()).toBe(before + 1);
  await page.evaluate(() => (window as Fixture).fixture.changeReactOptions());
  await dialog.getByRole('button', { name: 'From React' }).click();
  expect(await updates()).toBe(before + 1);
  expect(await page.evaluate(() => (window as Fixture).fixture.reactPlacements)).toEqual(['latest']);
});
