// The previous and next item peek out beside the sheet, so it's clear there is more. Swiping sideways drags the sheet
// and its neighbour together; past the commit point (or with a flick) they glide over and the sheet shows the next
// item. A tap on a peek goes there too. In the wide card the peeks become round previous and next buttons.

import { createSpring, project, reducedMotion, type Spring } from './spring.js';
import type { SheetItemId, SheetPeekOptions } from './types.js';

export interface PeekHost {
  readonly element: HTMLElement;
  /** The sheet's scrolling body: back at the top when the sheet moves to another item. */
  readonly body: HTMLElement;
  readonly isOpen: boolean;
}

const CHEVRON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';

/** What decides how a sheet looks, each a `--lg-sheet-*` property. */
const LOOKS =
  'background transparency clear blur radius text accent rim highlight shadow grabber grabber-width light-angle padding'.split(
    ' ',
  );

/** Resolves when what's in `element` is drawn and its pictures can be shown at once, or soon anyway. */
async function unpacked(element: HTMLElement): Promise<void> {
  const ready = async () => {
    // A framework may still have to put the new content in.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await Promise.allSettled([...element.querySelectorAll('img')].map((image) => image.decode()));
  };
  await Promise.race([ready(), new Promise((resolve) => setTimeout(resolve, 300))]);
}

export class Peeks {
  private readonly sides = new Map<1 | -1, HTMLButtonElement>();
  private readonly spring: Spring;
  private readonly resizeObserver: ResizeObserver;
  private offset = 0;
  private x = 0;
  private width = 0;
  private wide = false;
  private committing: 1 | -1 | 0 = 0;
  /** It has slid over, and the neighbour covers the sheet until what the sheet shows now is ready to be seen. */
  private landing = 0;
  private landings = 0;
  private nudged = false;
  private nudging: Spring | null = null;

  constructor(
    private readonly host: PeekHost,
    private readonly options: SheetPeekOptions,
  ) {
    for (const side of [-1, 1] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `lg-sheet-peek lg-sheet-peek--${side < 0 ? 'previous' : 'next'}`;
      button.tabIndex = -1;
      // A tap on a peek keeps focus in the sheet, so Escape and the focus trap keep working.
      button.addEventListener('pointerdown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        if (!this.wide) this.host.element.focus({ preventScroll: true });
        this.go(side);
      });
      this.sides.set(side, button);
    }
    this.spring = createSpring(0, (x) => this.slide(x), {
      response: 0.3,
      dampingRatio: 1,
      onRest: () => this.landed(),
    });
    this.resizeObserver = new ResizeObserver(this.measure);
    host.element.classList.add('lg-sheet--peeks');
  }

  get swipes(): boolean {
    return this.options.swipe !== false && !this.wide;
  }

  private get gap(): number {
    return this.options.gap ?? 8;
  }

  mount(layer: HTMLElement): void {
    for (const peek of this.sides.values()) layer.insertBefore(peek, this.host.element);
    this.resizeObserver.observe(this.host.element);
    window.addEventListener('resize', this.measure);
    this.refresh();
    this.nudge();
  }

  unmount(): void {
    this.stopNudge();
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.measure);
    // A glide cut short by closing: drop it, or swiping would stay off for good.
    this.committing = 0;
    this.landing = 0;
    this.spring.set(0);
    for (const peek of this.sides.values()) peek.remove();
  }

  destroy(): void {
    this.unmount();
    this.spring.stop();
    this.host.element.classList.remove('lg-sheet--peeks', 'lg-sheet--has-peeks');
    this.host.element.style.translate = '';
  }

  setWide(wide: boolean): void {
    this.wide = wide;
    for (const peek of this.sides.values()) {
      peek.classList.toggle('lg-sheet-peek--button', wide);
      peek.tabIndex = wide ? 0 : -1;
    }
    this.refresh();
  }

  /** Draw the neighbours again, after the shown item changed. */
  refresh(): void {
    // Once is enough, after it has landed. Until then the neighbour is what you see.
    if (this.landing) return;
    let any = false;
    for (const [side, peek] of this.sides) {
      const id = this.options.source.neighbour(side);
      peek.hidden = id === undefined;
      if (id === undefined) continue;
      any = true;
      this.fill(peek, id);
    }
    this.host.element.classList.toggle('lg-sheet--has-peeks', any);
    this.dress();
    this.measure();
  }

  /** The same glass as the sheet, so nothing changes when one takes the other's place. */
  dress(): void {
    const { element } = this.host;
    const style = getComputedStyle(element);
    // Also what the page's own styles set on `.lg-sheet`.
    const looks = LOOKS.map((look) => [`--lg-sheet-${look}`, style.getPropertyValue(`--lg-sheet-${look}`)] as const);
    for (const peek of this.sides.values()) {
      for (const [name, value] of looks) {
        if (value) peek.style.setProperty(name, value);
        else peek.style.removeProperty(name);
      }
      peek.style.colorScheme = element.style.colorScheme;
      for (const look of ['clear', 'no-rim'])
        peek.classList.toggle(`lg-sheet-peek--${look}`, element.classList.contains(`lg-sheet--${look}`));
    }
  }

  /** With a preview the neighbours are whole sheets, laid out like this one, so a swipe moves cards, not content. */
  private get full(): boolean {
    return Boolean(this.options.preview) && !this.wide;
  }

  private fill(peek: HTMLButtonElement, id: SheetItemId): void {
    const head = document.createElement('span');
    head.className = 'lg-sheet-peek__head';
    head.append(this.options.source.head(id));
    const name = head.textContent?.trim();
    if (name) peek.setAttribute('aria-label', name);
    peek.classList.toggle('lg-sheet-peek--full', this.full);
    if (this.full && this.options.preview) {
      // The same parts as the sheet (grabber space, bar, body, content) and the page's classes on the sheet, so the
      // preview lines up with what the sheet shows once it moves there.
      const sheet = this.host.element;
      const extra = [...sheet.classList].filter((name) => !name.startsWith('lg-sheet'));
      peek.className = [
        'lg-sheet-peek',
        `lg-sheet-peek--${peek === this.sides.get(-1) ? 'previous' : 'next'}`,
        'lg-sheet-peek--full',
        ...extra,
      ].join(' ');
      const rim = document.createElement('span');
      rim.className = 'lg-sheet__rim';
      const parts: Element[] = [rim];
      const grabber = sheet.querySelector(':scope > .lg-sheet__grabber');
      if (grabber && !(grabber as HTMLElement).hidden) {
        const space = document.createElement('span');
        space.className = 'lg-sheet__grabber lg-sheet-peek__grabber';
        parts.push(space);
      }
      const bar = sheet.querySelector(':scope > .lg-sheet__bar');
      if (bar) {
        const copy = bar.cloneNode(true) as Element;
        for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
        parts.push(copy);
      }
      const body = document.createElement('div');
      body.className = 'lg-sheet__body lg-sheet-peek__body';
      const content = document.createElement('div');
      content.className = 'lg-sheet__content';
      content.append(this.options.preview(id));
      body.append(content);
      parts.push(body);
      peek.replaceChildren(...parts);
      // Pictures are unpacked before they come into sight, rather than while they slide in.
      void unpacked(body);
      peek.inert = false;
      for (const child of parts) (child as HTMLElement).inert = true;
      return;
    }
    const chevron = document.createElement('span');
    chevron.className = 'lg-sheet-peek__chevron';
    chevron.innerHTML = CHEVRON;
    peek.replaceChildren(head, chevron);
  }

  private measure = (): void => {
    const sheet = this.host.element;
    if (!sheet.isConnected) return;
    const { offsetWidth: width, offsetHeight: height, offsetLeft: left, offsetTop: top } = sheet;
    this.width = width;
    for (const [side, peek] of this.sides) {
      if (this.wide) {
        peek.style.width = peek.style.height = '';
        peek.style.left = `${side < 0 ? left - 64 : left + width + 16}px`;
        peek.style.top = `${top + height / 2 - 24}px`;
      } else {
        peek.style.width = `${width}px`;
        peek.style.height = `${height}px`;
        peek.style.top = '';
        peek.style.left = `${left + side * (width + this.gap)}px`;
      }
    }
    this.slide(this.spring.value);
  };

  /** Follows the sheet: `offset` is how far the bottom sheet sits below its full height. */
  place(offset: number, shown: number): void {
    this.offset = offset;
    for (const peek of this.sides.values()) peek.style.opacity = this.wide ? String(Math.min(1, shown)) : '';
    this.slide(this.x);
  }

  private slide(x: number): void {
    this.x = x;
    const sheet = this.host.element;
    sheet.style.translate = x ? `${x}px 0` : '';
    // Nearing the commit point the gap between the sheet and its neighbour closes, like a magnet.
    const reach = this.width ? Math.min(1, Math.abs(x) / (this.width * 0.5)) : 0;
    const pull = this.gap * reach * reach * Math.sign(x);
    for (const [side, peek] of this.sides) {
      if (peek.hidden) continue;
      const y = this.wide ? 0 : this.offset + (this.full ? 0 : 14 * (1 - reach));
      const toward = Math.sign(x) === -side ? pull : 0;
      peek.style.transform = `translate3d(${this.wide ? 0 : x + toward}px, ${y}px, 0)`;
    }
  }

  // ---------------------------------------------------------------------------------------------- swiping

  canStart(): boolean {
    if (this.landing) this.finish(this.landing);
    return this.swipes && [...this.sides.values()].some((peek) => !peek.hidden) && !this.committing;
  }

  begin(): void {
    this.stopNudge();
    this.spring.stop();
    this.host.element.classList.add('lg-sheet--swiping');
  }

  private stopNudge(): void {
    this.nudging?.stop();
    this.nudging = null;
  }

  drag(dx: number): void {
    const side: 1 | -1 = dx < 0 ? 1 : -1;
    const peek = this.sides.get(side);
    if (!peek || peek.hidden) {
      // Nothing that way: give like a rubber band.
      const width = this.width || window.innerWidth;
      const pulled = (1 - 1 / ((0.55 * Math.abs(dx)) / width + 1)) * width;
      this.spring.set(Math.sign(dx) * pulled);
      return;
    }
    this.spring.set(dx);
  }

  release(dx: number, velocity: number): void {
    this.host.element.classList.remove('lg-sheet--swiping');
    const side: 1 | -1 = dx < 0 ? 1 : -1;
    const peek = this.sides.get(side);
    const projected = dx + project(velocity) * 0.25;
    const commit = peek && !peek.hidden && Math.abs(projected) > this.width * 0.4 && Math.sign(projected) === -side;
    if (!commit) {
      this.spring.to(0, velocity);
      return;
    }
    this.committing = side;
    // The gap has closed by the time it lands, so one sheet width puts the neighbour exactly where the sheet was.
    this.spring.to(-side * this.width, velocity);
  }

  private landed(): void {
    const side = this.committing;
    if (!side || this.landing) return;
    const id = this.options.source.neighbour(side);
    const landing = ++this.landings;
    this.landing = landing;
    // The neighbour's preview shows its top, so the sheet starts there too.
    this.host.body.scrollTop = 0;
    if (id !== undefined) this.options.source.go(id, side);
    // The neighbour stays where the sheet will be until the sheet's own content is drawn and its pictures are unpacked.
    // Then they change places, which can't be seen.
    if (!this.full) this.finish(landing);
    else void unpacked(this.host.body).then(() => this.finish(landing));
  }

  private finish(landing: number): void {
    if (this.landing !== landing) return;
    this.landing = 0;
    this.committing = 0;
    this.refresh();
    this.spring.set(0);
  }

  private go(side: 1 | -1): void {
    if (this.landing) this.finish(this.landing);
    if (this.committing) return;
    const id = this.options.source.neighbour(side);
    if (id === undefined || !this.host.isOpen) return;
    if (this.wide || reducedMotion()) {
      this.options.source.go(id, side);
      this.refresh();
      return;
    }
    this.committing = side;
    this.spring.to(-side * this.width);
  }

  /** The first few times, the sheet slides a little to one side and back, showing what's beside it. */
  private nudge(): void {
    const setting = this.options.nudge;
    if (!setting || this.nudged || this.wide || reducedMotion()) return;
    this.nudged = true;
    const times = typeof setting === 'object' ? (setting.times ?? 3) : 3;
    const key = `lg-sheet:nudges:${typeof setting === 'object' ? (setting.key ?? 'default') : 'default'}`;
    let seen = 0;
    try {
      seen = Number(localStorage.getItem(key) ?? 0);
    } catch {}
    if (seen >= times) return;
    window.setTimeout(() => {
      const side = [1, -1].find((s) => !this.sides.get(s as 1 | -1)?.hidden) as 1 | -1 | undefined;
      if (!side || !this.host.isOpen || this.spring.moving || this.x) return;
      try {
        localStorage.setItem(key, String(seen + 1));
      } catch {}
      const nudge = createSpring(0, (x) => this.slide(x), {
        response: 0.32,
        dampingRatio: 0.8,
        onRest: () => {
          if (this.nudging === nudge && nudge.value === 0) this.nudging = null;
        },
      });
      this.nudging = nudge;
      nudge.to(-side * 30);
      window.setTimeout(() => {
        if (this.nudging === nudge) nudge.to(0);
      }, 260);
    }, 650);
  }
}
