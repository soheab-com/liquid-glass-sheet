import { expect, type Page, test } from '@playwright/test';
import { drag, FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const rim = { glass: { refraction: 'rim' } };
const edge = (page: Page) => page.locator('.lg-sheet__bend');

/** The colour painted for a point on the screen, and how far the painting is from where the page is. */
const painted = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector<HTMLCanvasElement>('.lg-sheet__bend canvas')!;
      const box = canvas.getBoundingClientRect();
      const sharp = canvas.width / box.width;
      const pen = canvas.getContext('2d')!;
      return {
        left: Math.round(box.left),
        top: Math.round(box.top),
        color: [...pen.getImageData((x! - box.left) * sharp, (y! - box.top) * sharp, 1, 1).data],
      };
    },
    [x, y],
  );

test.beforeEach(async ({ page }) => {
  await page.goto(FIXTURE);
  await page.evaluate(() => {
    const block = document.createElement('div');
    block.style.cssText = 'position:fixed;left:0;right:0;top:300px;bottom:0;background:rgb(200, 30, 60)';
    document.body.prepend(block);
  });
});

test('the edge shows the page where it is, also after a drag', async ({ page }) => {
  await mount(page, { ...rim, stepBack: false });
  await expect(edge(page)).toHaveCSS('opacity', '1');
  expect(await painted(page, 5, 600)).toEqual({ left: 0, top: 0, color: [200, 30, 60, 255] });
  const top = await page.locator('.lg-sheet').evaluate((element) => element.getBoundingClientRect().top);
  await drag(page, 195, top + 10, 0, -300);
  await settled(page);
  expect(await painted(page, 5, 600)).toMatchObject({ left: 0, top: 0 });
  await expect(edge(page)).toBeVisible();
});

test('it gets done on a page that never stops changing', async ({ page }) => {
  await page.evaluate(() => {
    for (let i = 0; i < 600; i++) document.querySelector('main')!.append(document.createElement('p'));
    setInterval(() => document.dispatchEvent(new Event('scroll')), 30);
    // Slow frames, as on an old phone.
    const slow = () => {
      const start = performance.now();
      while (performance.now() - start < 80);
      requestAnimationFrame(slow);
    };
    slow();
  });
  await mount(page, rim);
  await expect(edge(page)).toHaveCSS('opacity', '1', { timeout: 10_000 });
});

test('it goes with the sheet, and a sheet on a sheet has none', async ({ page }) => {
  await mount(page, rim);
  await expect(edge(page)).toHaveCount(1);
  await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    w.second = w.sheets.mountLiquidGlassSheet({ label: 'Second', content: 'On top', glass: { refraction: 'rim' } });
  });
  await settled(page);
  await expect(edge(page)).toHaveCount(1);
  await page.evaluate(async () => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    await w.second.close();
    await w.sheet.close();
  });
  await expect(edge(page)).toHaveCount(0);
});

test('without it nothing is painted', async ({ page }) => {
  await mount(page, { glass: { refraction: false } });
  await page.waitForTimeout(400);
  await expect(edge(page)).toHaveCount(0);
});
