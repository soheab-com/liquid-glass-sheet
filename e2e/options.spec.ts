import { expect, test } from '@playwright/test';
import type { LiquidGlassSheet, LiquidGlassSheetOptions } from '../src/types';
import { FIXTURE, mount } from './helpers';

type Fixture = Window & {
  sheets: { mountLiquidGlassSheet(options: LiquidGlassSheetOptions): LiquidGlassSheet };
};

for (const width of [390, 1280]) {
  test.describe(`options at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('opening keeps moving and resolves when options change', async ({ page }) => {
      const now = new Date();
      await page.clock.install({ time: now });
      await page.clock.pauseAt(new Date(now.getTime() + 60_000));
      await page.goto(FIXTURE);
      for (const [initial, delay, reopen] of [
        [1, 0, false],
        [0, 0, false],
        [1, 100, false],
        [1, 30, true],
      ] as const) {
        const run = await page.evaluateHandle(
          ({ initial, delay, reopen }) => {
            const outcome: { before?: string; after?: string; opacity?: string } = {};
            const run = async () => {
              const content = document.createElement('div');
              content.style.height = '180px';
              const sheet = (window as unknown as Fixture).sheets.mountLiquidGlassSheet({
                label: 'Before',
                content,
                initial,
                open: false,
                detents: ['medium', 'large'],
                stepBack: false,
                glass: { transparency: 100, adapt: false, rim: false },
              });
              let closing: Promise<void> | undefined;
              if (reopen) {
                await sheet.open();
                closing = sheet.close();
                await new Promise((resolve) => setTimeout(resolve, 60));
              }
              const opening = sheet.open();
              if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
              outcome.before = sheet.element.style.transform;
              sheet.setOptions({ label: 'After' });
              outcome.after = sheet.element.style.transform;
              await Promise.all([opening, closing]);
              outcome.opacity = getComputedStyle(sheet.element).opacity;
              sheet.destroy();
            };
            void run();
            return outcome;
          },
          { initial, delay, reopen },
        );
        await page.clock.runFor(3_000);
        const result = await run.jsonValue();
        expect(result.after).toBe(result.before);
        expect(result.opacity).toBe('1');
        await run.dispose();
      }
    });

    test('changing the target keeps the detent moving and the motion promises settle', async ({ page }) => {
      await page.goto(FIXTURE);
      const result = await page.evaluate(async () => {
        const sheet = (window as unknown as Fixture).sheets.mountLiquidGlassSheet({
          label: 'Motion',
          content: 'Content',
          open: false,
          wide: { gestures: true },
          detents: [200, 520],
          springs: { detent: { response: 0.5 } },
        });
        await sheet.open();
        const moving = sheet.setDetent(1);
        await new Promise((resolve) => setTimeout(resolve, 70));
        const before = sheet.element.style.transform;
        sheet.setOptions({ detents: [200, 410] });
        const after = sheet.element.style.transform;
        await moving;
        const height = sheet.element.offsetHeight - new DOMMatrix(getComputedStyle(sheet.element).transform).m42;
        const placing = sheet.moveTo('left');
        sheet.setOptions({ label: 'Placed' });
        await placing;
        const placement = sheet.placement;
        const closing = sheet.close();
        sheet.setOptions({ label: 'Closing' });
        await closing;
        const detached = !sheet.element.isConnected;
        sheet.destroy();
        return { before, after, height, placement, detached };
      });
      expect(result.after).toBe(result.before);
      expect(result.height).toBeCloseTo(410);
      expect(result.placement).toBe('left');
      expect(result.detached).toBe(true);
    });

    test('an element reset leaves the sheet chrome and content boxes in place', async ({ page }) => {
      await page.goto(FIXTURE);
      await mount(page, { open: 'instant', bar: { title: 'Measured title' }, stepBack: false });
      const boxes = () =>
        page.evaluate(() => {
          return ['.lg-sheet', '.lg-sheet__bar', '.lg-sheet__title', '.lg-sheet__body', '.lg-sheet__content'].map(
            (selector) => {
              const element = document.querySelector(selector)!;
              const { x, y, width, height } = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              return [x, y, width, height, parseFloat(style.paddingLeft), parseFloat(style.paddingBottom)];
            },
          );
        });
      const before = await boxes();
      await page.addStyleTag({
        content:
          'div, p, h2, span, button, ul, li { margin: 0; padding: 0; border: 0; font-size: 100%; font-weight: inherit; }',
      });
      await expect.poll(boxes).toEqual(before);
    });
  });
}
