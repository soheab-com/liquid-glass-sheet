import { expect, type Page, test } from '@playwright/test';
import { drag, settled } from './helpers';

const home = '/scratch/site/';
test.use({ viewport: { width: 390, height: 844 } });
const wrong: string[] = [];
test.beforeEach(({ page, baseURL }) => {
  wrong.length = 0;
  page.on('pageerror', (error) => wrong.push(error.message));
  page.on('console', (message) => message.type() === 'error' && wrong.push(message.text()));
  // It only fetches its own files, and nothing anyone does is sent.
  page.on('request', (request) => {
    const own = request.url().startsWith(`${baseURL}${home}`) || /^(blob|data):/.test(request.url());
    if (!own || request.method() !== 'GET') wrong.push(`${request.method()} ${request.url()}`);
  });
});
test.afterEach(() => expect(wrong).toEqual([]));
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the start page is a sheet you pull up and put elsewhere', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('lg-sheet-demo:hopped', '1'));
  await page.goto(home);
  const sheet = page.locator('.lg-sheet');
  await settled(page);
  const low = (await sheet.boundingBox())!.y;
  await expect(page.getByRole('link', { name: 'Demo' })).toBeInViewport();
  await drag(page, 195, low + 10, 0, -420);
  await settled(page);
  expect((await sheet.boundingBox())!.y).toBeLessThan(low - 300);
  await page.getByRole('button', { name: 'Left', exact: true }).click();
  await settled(page);
  await expect(sheet).toHaveClass(/lg-sheet--left/);
  expect(await overflow(page)).toBe(0);
});

test('a visit is planned, kept, changed sides and cancelled in the demo', async ({ page }) => {
  await page.goto(`${home}demo/`);
  await settled(page);
  await page.getByRole('searchbox').fill('snow');
  await expect(page.locator('.nearby .place')).toHaveCount(1);
  await page.locator('.nearby .place').click();
  await settled(page);
  await page.locator('.lg-sheet').last().getByRole('button', { name: 'Plan a visit' }).click();
  await settled(page);
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByLabel('Note').fill('<b>tea</b>');
  await page.getByRole('button', { name: 'Plan it' }).click();
  await settled(page);
  await page.reload();
  await settled(page);
  await page.getByRole('button', { name: 'Your visit' }).click();
  await settled(page);
  const visits = page.getByRole('dialog', { name: 'Your visits' });
  await expect(visits).toContainText('3 people');
  await drag(page, 230, 600, -130, 0);
  await settled(page);
  await expect(visits).toHaveClass(/lg-sheet--left/);
  await visits.getByRole('button', { name: /Snow camp/ }).click();
  await settled(page);
  await expect(page.getByText('<b>tea</b>')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel the visit' }).click();
  await expect(page.getByText('Cancel Snow camp?')).toBeVisible();
  await settled(page);
  await page.getByRole('button', { name: 'Cancel the visit' }).last().click();
  await expect(visits).toContainText('Nothing planned yet');
});

test('every example in the docs starts, and a link to a section lands on it', async ({ page }) => {
  await page.goto(`${home}docs/#glass`);
  await page.waitForTimeout(900);
  const heading = (await page.locator('#glass h2').boundingBox())!;
  expect(heading.y).toBeGreaterThan(105);
  expect(heading.y).toBeLessThan(280);
  await expect(page.locator('.contents summary')).toHaveText('Glass');
  for (const figure of await page.locator('[data-live]').all()) {
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.locator('.lg-sheet').first()).toBeVisible();
  }
  expect(await overflow(page)).toBe(0);
});

test('the controls in the docs change the sheet and the code', async ({ page }) => {
  await page.goto(`${home}docs/#sides`);
  const figure = page.locator('[data-live=sides]');
  const code = page.locator('[data-code=sides] code');
  await expect(code).toContainText("placement: 'right'");
  await figure.getByRole('button', { name: 'Left', exact: true }).click();
  await expect(code).toContainText("placement: 'left'");
  await expect(figure.locator('.lg-sheet')).toHaveClass(/lg-sheet--left/);
  await page.getByRole('tab', { name: 'Vue' }).click();
  await expect(page.locator('#in-vue')).toBeVisible();
  await expect(page.locator('#in-react')).toBeHidden();
});

test('the builder fits on a phone, and its link and code follow the settings', async ({ page }) => {
  await page.goto(`${home}builder/`);
  await settled(page);
  expect(await overflow(page)).toBe(0);
  const frame = (await page.locator('#frame').boundingBox())!;
  expect(frame.x).toBeGreaterThanOrEqual(0);
  expect(frame.x + frame.width).toBeLessThanOrEqual(390);
  await page.locator('#c-placement').selectOption('left');
  await page.locator('#c-movable').check();
  await expect(page.locator('#code')).toContainText("placement: 'left'");
  await page.reload();
  await expect(page.locator('#code')).toContainText('movable: true');
  await page.getByRole('tab', { name: 'HTML' }).click();
  await expect(page.locator('#code')).toContainText('placement="left"');
});
