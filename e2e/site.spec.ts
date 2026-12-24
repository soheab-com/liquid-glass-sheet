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
  // The place is still open and the list still all the way up, so those go first.
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(1);
  await page.getByRole('button', { name: 'Make smaller' }).click();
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

test('a neighbour looks just like the sheet, and covers it until the pictures can be seen', async ({ page }) => {
  await page.goto(`${home}demo/#waterfall`);
  const sheet = page.locator('.lg-sheet--has-peeks');
  const next = page.locator('.lg-sheet-peek--next');
  await expect(next).toHaveClass(/lg-sheet-peek--full/);
  await settled(page);
  // The page's own look reaches it too, so nothing shifts or changes colour when they change places.
  const looks = (selector: string) =>
    page.evaluate((selector) => {
      const glass = document.querySelector(selector) as HTMLElement;
      const { backgroundColor, color, borderRadius, boxShadow, textShadow, colorScheme } = getComputedStyle(glass);
      const at = glass.getBoundingClientRect();
      const parts = [...glass.querySelectorAll('.lg-sheet__grabber, .item, .item > *')].map((part) => {
        const box = part.getBoundingClientRect();
        return [part.tagName === 'BUTTON' ? 'SPAN' : part.tagName, box.left - at.left, box.top - at.top, box.width].map(
          (value) => (typeof value === 'number' ? Math.round(value * 10) / 10 : value),
        );
      });
      const blur = getComputedStyle(glass).backdropFilter.replace('blur(0px) ', '');
      return { backgroundColor, color, borderRadius, boxShadow, textShadow, colorScheme, blur, parts };
    }, selector);
  const before = await looks('.lg-sheet-peek--next');
  expect(before.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  expect(before.blur).toContain('blur(');
  const own = await looks('.lg-sheet--has-peeks');
  expect({ ...before, parts: [] }).toEqual({ ...own, parts: [] });

  // Whenever the sheet is back in its place, its picture is ready. Each neighbour is drawn once.
  await page.evaluate(() => {
    const glass = document.querySelector('.lg-sheet--has-peeks') as HTMLElement;
    const peek = document.querySelector('.lg-sheet-peek--next') as HTMLElement;
    const seen = { drawn: 0, unready: 0 };
    Object.assign(window, { seen });
    new MutationObserver(() => seen.drawn++).observe(peek, { childList: true });
    new MutationObserver(() => {
      if (!glass.style.translate && !glass.querySelector('img')?.complete) seen.unready++;
    }).observe(glass, { attributes: true, attributeFilter: ['style'] });
  });
  const box = (await sheet.boundingBox())!;
  await drag(page, box.x + 300, box.y + 260, -260, 2);
  await expect(sheet.locator('h2')).toHaveText('Granite valley');
  await settled(page);
  expect(await page.evaluate(() => (window as unknown as { seen: object }).seen)).toEqual({ drawn: 1, unready: 0 });
  expect((await looks('.lg-sheet--has-peeks')).parts).toEqual(before.parts);

  // Straight on to the next one, without waiting for anything.
  await next.click({ position: { x: 4, y: 200 } });
  await expect(sheet.locator('h2')).toHaveText('Green ridge');
  await settled(page);
  expect((await sheet.boundingBox())!.x).toBe(box.x);
});

test('a date field is as wide as the others, also where phones have their own idea', async ({ page }) => {
  await page.goto(`${home}demo/#valley`);
  await settled(page);
  await page.locator('.lg-sheet').getByRole('button', { name: 'Plan a visit' }).click();
  await settled(page);
  const [day, note] = [page.locator('input[type=date]'), page.locator('textarea')];
  expect(await day.evaluate((field) => getComputedStyle(field).appearance)).toBe('none');
  expect((await day.boundingBox())!.width).toBe((await note.boundingBox())!.width);
});

test('a reload puts back every open sheet, with what you typed', async ({ page }) => {
  await page.goto(`${home}demo/`);
  await settled(page);
  await page.getByRole('searchbox').fill('mountains');
  await page.getByRole('button', { name: /Granite valley/ }).click();
  await settled(page);
  await page.locator('.lg-sheet-peek--next').click({ position: { x: 4, y: 200 } });
  await expect(page.locator('.lg-sheet--has-peeks h2')).toHaveText('Green ridge');
  await settled(page);
  await page.locator('.lg-sheet--has-peeks').getByRole('button', { name: 'Plan a visit' }).click();
  await settled(page);
  await page.getByLabel('Note').fill('Bring rope');
  await page.getByRole('button', { name: 'One more' }).click();

  const places = () =>
    page
      .locator('.lg-sheet')
      .evaluateAll((sheets) => sheets.map((sheet) => [sheet.ariaLabel, Math.round(sheet.getBoundingClientRect().top)]));
  const before = await places();
  expect(before).toHaveLength(3);
  await page.reload();
  await expect(page.locator('.lg-sheet')).toHaveCount(3);
  // Straight away, not sliding in again.
  expect(await places()).toEqual(before);
  await expect(page.getByLabel('Note')).toHaveValue('Bring rope');
  await expect(page.locator('output', { hasText: '3' })).toBeVisible();
  await expect(page.locator('.lg-sheet--has-peeks h2')).toHaveText('Green ridge');

  // Closed from front to back, and then they stay closed.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.lg-sheet')).toHaveCount(2);
  await settled(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lg-sheet')).toHaveCount(1);
  await page.reload();
  await settled(page);
  await expect(page.locator('.lg-sheet')).toHaveCount(1);
  await expect(page.getByRole('searchbox')).toHaveValue('mountains');
  await expect(page.locator('.places .place')).toHaveCount(3);
});

test('the builder and the docs keep their groups and tabs through a reload', async ({ page }) => {
  await page.goto(`${home}builder/`);
  const groups = page.locator('#controls > details');
  const open = () => groups.evaluateAll((all) => all.map((group) => (group as HTMLDetailsElement).open));
  const last = groups.last().locator('summary');
  await last.click();
  await page.locator('[data-tab=css]').click();
  const before = await open();
  await page.reload();
  expect(await open()).toEqual(before);
  await expect(page.locator('[data-tab=css]')).toHaveAttribute('aria-selected', 'true');

  await page.goto(`${home}docs/`);
  await page.locator('#tab-react').press('ArrowRight');
  const chosen = await page.locator('[role=tab][aria-selected=true]').textContent();
  await page.reload();
  await expect(page.locator('[role=tab][aria-selected=true]')).toHaveText(chosen!);
});
