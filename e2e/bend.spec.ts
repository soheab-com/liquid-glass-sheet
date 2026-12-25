import { expect, type Page, test } from '@playwright/test';
import { drag, FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const rim = { glass: { refraction: 'rim' } };
const edge = (page: Page) => page.locator('.lg-sheet__bend');

/** The colour painted for a point on the screen, and how far the painting is from where the page is. */
const painted = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const image = document.querySelector<HTMLImageElement>('.lg-sheet__bend img')!;
      const box = image.getBoundingClientRect();
      const sharp = image.naturalWidth / box.width;
      const pen = Object.assign(document.createElement('canvas'), {
        width: image.naturalWidth,
        height: image.naturalHeight,
      }).getContext('2d')!;
      pen.drawImage(image, 0, 0);
      return {
        left: Math.round(box.left),
        top: Math.round(box.top),
        // Rounded, as the picture is a JPEG.
        color: [...pen.getImageData((x! - box.left) * sharp, (y! - box.top) * sharp, 1, 1).data].map(
          (value) => Math.round(value / 10) * 10,
        ),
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
  expect(await painted(page, 5, 600)).toEqual({ left: 0, top: 0, color: [200, 30, 60, 260] });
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

test('text only bends when asked for, and can be turned on while open', async ({ page }) => {
  await page.evaluate(() => {
    const text = document.createElement('p');
    text.textContent = 'MMMMMMMM';
    text.style.cssText =
      'position:fixed;left:20px;top:600px;margin:0;z-index:1;font:700 40px/50px sans-serif;color:rgb(0, 0, 255)';
    document.body.append(text);
  });
  await mount(page, { ...rim, stepBack: false });
  await expect(edge(page)).toHaveCSS('opacity', '1');
  /** Where the blue letters are on the canvas, in pixels of the page. */
  const letters = () =>
    page.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('.lg-sheet__bend img')!;
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const sharp = canvas.width / innerWidth;
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
      let [left, top, bottom] = [Infinity, Infinity, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! > 20 || data[i + 1]! > 20 || data[i + 2]! < 230) continue;
        const y = Math.floor(i / 4 / canvas.width) / sharp;
        left = Math.min(left, ((i / 4) % canvas.width) / sharp);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      return bottom ? { left, top, bottom } : null;
    });
  expect(await letters()).toBeNull();
  await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    (window as any).sheet.setOptions({ glass: { refraction: 'rim', refractionText: true } });
  });
  await expect.poll(letters).not.toBeNull();
  const found = (await letters())!;
  expect(found.left).toBeGreaterThan(20);
  expect(found.left).toBeLessThan(28);
  // Capitals of 40 pixels stand in the middle of their line of 50.
  expect(found.top).toBeGreaterThan(604);
  expect(found.bottom).toBeLessThan(645);
});

/** The colour the glass itself shows at a point on the screen. */
const shown = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector<HTMLCanvasElement>('.lg-sheet__bend canvas');
      if (!canvas) return null;
      const box = canvas.getBoundingClientRect();
      const { data } = canvas
        .getContext('2d')!
        .getImageData(
          Math.floor(((x! - box.left) / box.width) * canvas.width),
          Math.floor(((y! - box.top) / box.height) * canvas.height),
          1,
          1,
        );
      return { color: [...data], height: Math.round(box.height), width: Math.round(box.width) };
    },
    [x, y],
  );
const topOf = (page: Page) => page.locator('.lg-sheet').evaluate((element) => element.getBoundingClientRect().top);

for (const refraction of ['frosted', 'lens'] as const)
  test(`blurry glass bends too, and follows the page: ${refraction}`, async ({ page }) => {
    // Blue above, red below, so it shows which part of the page the glass is looking at.
    await page.evaluate(() => {
      const block = document.createElement('div');
      block.style.cssText = 'position:fixed;left:0;right:0;top:0;height:300px;background:rgb(20, 40, 220)';
      document.body.append(block);
    });
    await mount(page, { glass: { refraction, blur: 12 }, stepBack: false });
    await expect(edge(page)).toHaveCSS('opacity', '1');
    const low = await topOf(page);
    expect(low).toBeGreaterThan(330);
    const red = (await shown(page, 195, low + 4))!;
    expect(red.color[0]).toBeGreaterThan(red.color[2]! + 60);
    // The edge is a strip. The lens is the sheet.
    if (refraction === 'lens') expect(red.height).toBeGreaterThan(300);
    else expect(red.height).toBe(132);
    await drag(page, 195, low + 10, 0, -340);
    await settled(page);
    const high = await topOf(page);
    expect(high).toBeLessThan(120);
    const blue = (await shown(page, 195, high + 4))!;
    expect(blue.color[2]).toBeGreaterThan(blue.color[0]! + 60);
    await page.evaluate(async () => {
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      await (window as any).sheet.close();
    });
    await expect(edge(page)).toHaveCount(0);
  });

test('the kind of glass can change while the sheet is open', async ({ page }) => {
  await mount(page, { ...rim, stepBack: false });
  await expect(edge(page).locator('img')).toHaveCount(1);
  await expect(edge(page)).toHaveCSS('opacity', '1');
  const turn = (refraction: string) =>
    page.evaluate((refraction) => {
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      (window as any).sheet.setOptions({ glass: { refraction } });
    }, refraction);
  for (const refraction of ['lens', 'frosted']) {
    await turn(refraction);
    await expect.poll(async () => (await shown(page, 195, (await topOf(page)) + 20))?.color[0]).toBeGreaterThan(150);
    await expect(edge(page)).toHaveCSS('opacity', '1');
  }
  await turn('rim');
  await expect(edge(page).locator('img')).toHaveCount(1);
  await expect(edge(page)).toHaveCSS('opacity', '1');
});

test('without it nothing is painted', async ({ page }) => {
  await mount(page, { glass: { refraction: false } });
  await page.waitForTimeout(400);
  await expect(edge(page)).toHaveCount(0);
});

test('a panel of your own can have the same edge', async ({ page }) => {
  await page.evaluate(async () => {
    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;z-index:9;left:0;right:0;bottom:0;height:300px;border-radius:28px 28px 0 0';
    document.body.append(panel);
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const w = window as any;
    w.edge = w.sheets.bendEdge(panel);
  });
  await expect(edge(page)).toHaveCSS('opacity', '1');
  expect(await painted(page, 5, 600)).toEqual({ left: 0, top: 0, color: [200, 30, 60, 260] });
  const call = (name: string) =>
    page.evaluate((name) => (window as unknown as { edge: Record<string, () => void> }).edge[name]!(), name);
  await call('hide');
  await expect(edge(page)).toHaveCSS('opacity', '0');
  await call('refresh');
  await expect(edge(page)).toHaveCSS('opacity', '1');
  await call('destroy');
  await expect(edge(page)).toHaveCount(0);
});
