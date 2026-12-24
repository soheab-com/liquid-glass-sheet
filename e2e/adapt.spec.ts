import { expect, type Page, test } from '@playwright/test';
import { FIXTURE, mount, settled } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

/** Puts a picture behind the sheet: one colour, or stripes of two. */
async function behind(page: Page, ...colors: string[]) {
  await page.goto(FIXTURE);
  await page.evaluate(async (colors) => {
    document.documentElement.style.colorScheme = 'light dark';
    const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 80 });
    const pen = canvas.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      pen.fillStyle = colors[i % colors.length]!;
      pen.fillRect(0, i * 10, 40, 10);
    }
    const image = Object.assign(new Image(), { src: canvas.toDataURL() });
    image.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
    await image.decode();
    document.body.prepend(image);
  }, colors);
}
const look = (page: Page) =>
  page.evaluate(() => {
    const { style } = document.querySelector<HTMLElement>('.lg-sheet')!;
    return {
      scheme: style.colorScheme,
      clear: Number(style.getPropertyValue('--lg-sheet-transparency')),
      asked: style.getPropertyValue('--lg-sheet-clear'),
    };
  });
const clear = { backdrop: { dim: 0 }, glass: { transparency: 100, blur: 12 } };

test('in the dark, clear glass over a bright picture gets dark text', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await behind(page, '#f4f8ff');
  await mount(page, clear);
  expect(await look(page)).toEqual({ scheme: 'light', clear: 100, asked: '1.00' });
  // The frost still works on glass that is all clear.
  expect(await page.locator('.lg-sheet').evaluate((element) => getComputedStyle(element).backdropFilter)).toContain(
    'blur(12px)',
  );
});

test('over a dark picture it keeps the light text, and in the light it turns', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await behind(page, '#0a1220');
  await mount(page, clear);
  expect(await look(page)).toMatchObject({ scheme: '', clear: 100 });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(async () => (await look(page)).scheme).toBe('dark');
});

test('over a busy picture the glass keeps some tint, less clear glass is left alone', async ({ page }) => {
  await behind(page, '#ffffff', '#101010');
  await mount(page, clear);
  const { clear: kept } = await look(page);
  expect(kept).toBeGreaterThan(10);
  expect(kept).toBeLessThan(90);
  await page.evaluate(() =>
    (window as unknown as { sheet: { setOptions(o: object): void } }).sheet.setOptions({ glass: { transparency: 5 } }),
  );
  await settled(page);
  expect((await look(page)).clear).toBe(5);
});

test('a chosen theme stays, and adapt: false leaves everything as asked', async ({ page }) => {
  await behind(page, '#ffffff');
  await mount(page, { ...clear, glass: { transparency: 100, theme: 'dark' } });
  const dark = await look(page);
  expect(dark.scheme).toBe('dark');
  // Light text over white: it needs a good deal of tint.
  expect(dark.clear).toBeLessThan(70);
  await page.evaluate(() =>
    (window as unknown as { sheet: { setOptions(o: object): void } }).sheet.setOptions({
      glass: { transparency: 100, theme: 'dark', adapt: false },
    }),
  );
  await expect.poll(async () => (await look(page)).clear).toBe(100);
});

test('by default nothing changes on a plain page', async ({ page }) => {
  await page.goto(FIXTURE);
  await mount(page);
  const { style } = await page.locator('.lg-sheet').evaluate((element) => ({
    style: [element.style.colorScheme, element.style.getPropertyValue('--lg-sheet-transparency')],
  }));
  expect(style).toEqual(['', '']);
});
