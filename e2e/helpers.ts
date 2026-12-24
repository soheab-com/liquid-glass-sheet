import type { Page } from '@playwright/test';

export const FIXTURE = '/tests/fixture.html';

/** Waits until no spring is moving: every sheet's transform stays the same for a few frames. */
export async function settled(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const still = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const read = () =>
            [...document.querySelectorAll<HTMLElement>('.lg-sheet, .lg-sheet-peek')]
              .map((e) => `${e.style.transform}|${e.style.translate}|${e.style.opacity}`)
              .join();
          const first = read();
          let frames = 0;
          const tick = () => {
            if (read() !== first) return resolve(false);
            if (++frames >= 6) return resolve(true);
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );
    if (still) return;
  }
  throw new Error('The sheet never came to rest');
}

/** Mounts a sheet in the fixture with the given options (content is a list of `rows` rows). */
export async function mount(page: Page, options: Record<string, unknown> = {}, rows = 40): Promise<void> {
  await page.evaluate(
    ({ options, rows }) => {
      const list = document.createElement('ul');
      list.className = 'demo-list';
      for (let i = 1; i <= rows; i++) list.insertAdjacentHTML('beforeend', `<li>Row ${i}</li>`);
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const w = window as any;
      w.sheet = w.sheets.mountLiquidGlassSheet({ label: 'Test sheet', content: list, ...options });
    },
    { options, rows },
  );
  await settled(page);
}

export const detent = (page: Page) =>
  page.evaluate(() => (window as unknown as { sheet: { detent: number } }).sheet.detent);

/**
 * A slow drag with the mouse from (x, y) by (dx, dy): it holds still for a moment before letting go, so it never
 * counts as a flick. Use `flick` for flicks.
 */
export async function drag(page: Page, x: number, y: number, dx: number, dy: number, steps = 12): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps);
  await page.waitForTimeout(150);
  await page.mouse.up();
}

/**
 * A quick flick, dispatched inside the page at 8 ms a step so its speed doesn't depend on how fast the test runner
 * can send mouse moves. Starts on whatever is at (x, y).
 */
export async function flick(page: Page, x: number, y: number, dy: number, steps = 4): Promise<void> {
  await page.evaluate(
    ({ x, y, dy, steps }) =>
      new Promise<void>((resolve) => {
        const target = document.elementFromPoint(x, y)!;
        const init = (clientY: number) => ({
          pointerId: 7,
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          buttons: 1,
          clientX: x,
          clientY,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        target.dispatchEvent(new PointerEvent('pointerdown', init(y)));
        let i = 0;
        const step = () => {
          i++;
          window.dispatchEvent(new PointerEvent('pointermove', init(y + (dy * i) / steps)));
          if (i < steps) setTimeout(step, 8);
          else {
            window.dispatchEvent(new PointerEvent('pointerup', { ...init(y + dy), buttons: 0 }));
            resolve();
          }
        };
        setTimeout(step, 8);
      }),
    { x, y, dy, steps },
  );
}
