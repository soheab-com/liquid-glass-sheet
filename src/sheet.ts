// A bottom sheet modelled on iOS: detents, a grabber, glass, the page behind stepping back at the tallest detent, and
// gestures that hand their speed to a spring. While it moves only transform and opacity change.

import { brightnessOf, type Ink, judge, lookBehind } from './adapt.js';
import { createBar } from './bar.js';
import { type Bend, mountBend } from './bend.js';
import { attachGestures, type GestureHost } from './gestures.js';
import { watchKeyboard } from './keyboard.js';
import {
  below,
  layerIn,
  paintPage,
  push,
  refresh,
  remove,
  resetPage,
  type StackedSheet,
  topSheet,
  wantsScrollLock,
} from './layer.js';
import { Peeks } from './peeks.js';
import { mountRefraction, refractionMode } from './refraction.js';
import { createRims } from './rim.js';
import { createSpring, reducedMotion, type Spring } from './spring.js';
import type {
  LiquidGlassSheet,
  LiquidGlassSheetOptions,
  SheetBarOptions,
  SheetDetent,
  SheetGrabberOptions,
  SheetPeekOptions,
  SheetPlacement,
  SheetStepBackOptions,
} from './types.js';
import { isWide, type WideLayout } from './wide.js';

/**
 * A release counts as a flick when it's fast (FLICK px/s), or quick and short: faster than QUICK px/s in a gesture
 * shorter than QUICK_MS. A slow drag takes longer than that, so letting it go never flings the sheet.
 */
const FLICK = 1200;
const QUICK = 600;
const QUICK_MS = 350;
const DEFAULT_DETENTS: readonly SheetDetent[] = ['medium', 'large'];
const SPRINGS = {
  open: { response: 0.34, dampingRatio: 1 },
  detent: { response: 0.34, dampingRatio: 1 },
  close: { response: 0.3, dampingRatio: 1 },
  move: { response: 0.42, dampingRatio: 0.86 },
};
const MOVE_LABELS: Record<SheetPlacement, string> = {
  bottom: 'Move to the bottom',
  left: 'Move to the left',
  right: 'Move to the right',
  center: 'Move to the middle',
};
const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"]), [contenteditable]';

let sequence = 0;

class Sheet implements LiquidGlassSheet, StackedSheet, GestureHost {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  private readonly backdrop: HTMLElement;
  private readonly content: HTMLElement;
  private readonly grabber: HTMLElement;
  private bar: HTMLElement | null = null;
  private readonly spring: Spring;
  private readonly listeners = new AbortController();
  private readonly resizeObserver: ResizeObserver;
  private readonly detachGestures: () => void;
  private readonly stopKeyboard: () => void;
  private readonly rims = createRims();
  private refraction: ReturnType<typeof mountRefraction> | null = null;
  private bend: Bend | null = null;
  /** Something else than the sheet moving asked for another look at what's behind it. */
  private pageChanged = true;
  private peeks: Peeks | null = null;
  private readonly container: HTMLElement;
  private readonly contained: boolean;

  private options: LiquidGlassSheetOptions;
  private heightsPx: number[] = [];
  private full = 0;
  private index = 0;
  /** Where it rests when it stopped between detents (`stops: 'anywhere'`), or null at a detent. */
  private free: number | null = null;
  private mode: WideLayout = 'bottom';
  /** Where it was put, by the option, a drag or `moveTo()`. */
  private place: SheetPlacement = 'bottom';
  /** It was moved to the bottom, so a wide screen doesn't turn it into a card again. */
  private stay = false;
  /** How far it still is from its place while it moves to another one. */
  private readonly shift = { x: 0, y: 0, fade: 0 };
  private readonly shiftX: Spring;
  private readonly shiftY: Spring;
  private readonly shiftFade: Spring;
  private spot: HTMLElement | null = null;
  /** The shadow of a floating sheet, whose own is cut off together with its edges. */
  private shade: HTMLElement | null = null;
  private corner = 28;
  /** How far the page had stepped back before it moved to another place. */
  private looking = 0;
  /** The theme what's behind it asked for, over the page's own. */
  private scheme: 'light' | 'dark' | null = null;
  private liftBefore = 0;
  private lastLift = 0;
  private arrived: (() => void)[] = [];
  /** Where it was when a drag to another place began. */
  private caught: { x: number; y: number } | null = null;
  private opened = false;
  private closing: Promise<void> | null = null;
  private resolveClose: (() => void) | null = null;
  private waiters: (() => void)[] = [];
  private held = false;
  private stackLift = 0;
  private returnFocus: Element | null = null;
  private shown: Element | null = null;
  private extraClasses: string[] = [];
  /** The bar and peeks options the DOM was last built from. */
  private applied: { bar?: SheetBarOptions | undefined; peeks?: SheetPeekOptions | undefined } = {};

  constructor(options: LiquidGlassSheetOptions) {
    this.options = options;
    const id = `lg-sheet-${++sequence}`;
    this.container = options.container ?? document.body;
    this.contained = this.container !== document.body;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'lg-sheet-backdrop';
    this.backdrop.addEventListener('click', () => {
      if (this.options.backdrop?.closeOnTap ?? this.dismissible) void this.close();
    });

    this.element = document.createElement('section');
    this.element.id = id;
    this.element.setAttribute('role', 'dialog');
    this.element.tabIndex = -1;

    this.grabber = document.createElement('button');
    this.body = document.createElement('div');
    this.body.className = 'lg-sheet__body';
    this.content = document.createElement('div');
    this.content.className = 'lg-sheet__content';
    this.body.append(this.content);

    this.spring = createSpring(0, (value) => this.paint(value), {
      ...SPRINGS.open,
      onRest: (value) => this.rested(value),
    });

    const shifted = (axis: 'x' | 'y' | 'fade', precision: number) =>
      createSpring(
        0,
        (value) => {
          this.shift[axis] = value;
          if (this.opened) this.paint(this.spring.value);
        },
        { ...SPRINGS.move, precision, onRest: () => this.settled() },
      );
    this.shiftX = shifted('x', 0.1);
    this.shiftY = shifted('y', 0.1);
    this.shiftFade = shifted('fade', 0.004);
    this.place = options.placement ?? 'bottom';

    this.element.addEventListener('keydown', (event) => this.onKey(event), { signal: this.listeners.signal });
    this.detachGestures = attachGestures(this);
    this.stopKeyboard = watchKeyboard(this.element, () => this.options.keyboard !== false && this.opened);
    this.resizeObserver = new ResizeObserver(() => this.remeasure());
    const resized = () => {
      this.remeasure();
      this.lookAgain();
    };
    window.addEventListener('resize', resized, { signal: this.listeners.signal, passive: true });
    // The page can still scroll behind a sheet that isn't modal, or change its colours.
    window.addEventListener('scroll', ({ target }) => this.lookAgain(target), {
      signal: this.listeners.signal,
      passive: true,
      capture: true,
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.lookAgain(), {
      signal: this.listeners.signal,
    });

    this.apply();
    this.update();
    if (options.open !== false) void this.open();
    if (options.open === 'instant') this.spring.finish();
  }

  /** The layer is made when the sheet first opens, so a closed sheet leaves nothing on the page. */
  private get layer(): HTMLElement {
    const layer = layerIn(this.container);
    layer.classList.toggle('lg-sheet-layer--contained', this.contained);
    return layer;
  }

  // ---------------------------------------------------------------------------------------------------- options

  setOptions(options: Partial<Omit<LiquidGlassSheetOptions, 'container'>>): void {
    const contentChanged = 'content' in options && options.content !== this.options.content;
    const placementChanged = 'placement' in options && options.placement !== this.options.placement;
    const behind = 'stepBack' in options && options.stepBack !== this.options.stepBack;
    if ('glass' in options) {
      for (const name of Object.keys(this.options.glass?.colors ?? {})) {
        if (!(name in (options.glass?.colors ?? {}))) this.element.style.removeProperty(`--lg-sheet-${name}`);
      }
    }
    this.options = { ...this.options, ...options };
    if (placementChanged)
      void this.relocate(options.placement ?? 'bottom', { x: 0, y: 0 }, options.placement === 'bottom');
    if (behind && topSheet() === this) resetPage();
    this.apply();
    if (contentChanged) this.update();
    this.remeasure(true);
    if (this.opened) {
      if ('lockScroll' in options) wantsScrollLock(this, options.lockScroll !== false && !this.contained);
      refresh();
    }
  }

  private get dismissible(): boolean {
    return this.options.dismissible !== false;
  }

  private get detents(): readonly SheetDetent[] {
    const list = this.options.detents?.length ? this.options.detents : DEFAULT_DETENTS;
    return list;
  }

  /** Puts the options on the DOM: classes, tokens, grabber, bar, peeks, wide layout, refraction. */
  private apply(): void {
    const { options, element } = this;
    const glass = options.glass ?? {};
    // Swap only the page's own classes, so state classes (layout, dragging) stay.
    const extra = (options.className ?? '').split(/\s+/).filter(Boolean);
    element.classList.remove(...this.extraClasses);
    element.classList.add('lg-sheet', ...extra);
    this.extraClasses = extra;
    element.setAttribute('aria-label', options.label);
    if (glass.adapt === false || (glass.theme && glass.theme !== 'auto')) this.scheme = null;
    element.style.colorScheme = glass.theme && glass.theme !== 'auto' ? glass.theme : (this.scheme ?? '');
    const tokens: Record<string, string | undefined> = {
      '--lg-sheet-background': glass.background,
      '--lg-sheet-transparency':
        glass.transparency === undefined ? undefined : String(clamp(glass.transparency, 0, 100)),
      '--lg-sheet-blur': glass.blur === undefined ? undefined : `${glass.blur}px`,
      '--lg-sheet-radius': glass.radius,
      '--lg-sheet-width': options.size ?? options.wide?.width,
    };
    for (const [name, value] of Object.entries(glass.colors ?? {})) tokens[`--lg-sheet-${name}`] = value;
    for (const [name, value] of Object.entries(tokens)) {
      if (value === undefined) element.style.removeProperty(name);
      else element.style.setProperty(name, value);
    }
    const backdrop = options.backdrop ?? {};
    if (backdrop.color) this.backdrop.style.setProperty('--lg-sheet-backdrop-color', backdrop.color);
    else this.backdrop.style.removeProperty('--lg-sheet-backdrop-color');
    element.classList.toggle('lg-sheet--no-rim', glass.rim === false);
    element.classList.toggle('lg-sheet--clear', glass.transparency === 100 && !glass.blur);
    this.pageChanged = true;
    this.lookSoon(0);
    this.rims.sync(glass.rim === false ? [] : [element]);

    this.applyGrabber();
    // The bar and peeks are rebuilt only when their own options change, and the body is never taken out of the
    // sheet: moving it would blur a focused field and lose its scroll position.
    if (options.bar !== this.applied.bar) {
      this.bar?.remove();
      this.bar = options.bar ? createBar(options.bar, () => void this.close()) : null;
    }
    // Everything goes in front of the body; the body itself stays where it is once it's in the sheet.
    if (this.body.parentElement !== element) element.append(this.body);
    const before = [element.querySelector('.lg-sheet__rim'), this.grabber, this.bar].filter(isElement);
    for (const child of element.querySelectorAll(':scope > .lg-sheet__bar')) if (child !== this.bar) child.remove();
    // Back to front, so each one's neighbour is already in place.
    for (let i = before.length - 1; i >= 0; i--) {
      const next = before[i + 1] ?? this.body;
      if (before[i].nextElementSibling !== next) element.insertBefore(before[i], next);
    }

    if (options.peeks !== this.applied.peeks) {
      this.peeks?.destroy();
      this.peeks = options.peeks ? new Peeks(this, options.peeks) : null;
      if (this.peeks && this.opened) this.peeks.mount(this.layer);
    }
    this.applied = { bar: options.bar, peeks: options.peeks };
    this.peeks?.dress();

    this.watchWide();

    const wantsRefraction = glass.refraction === true && !reducedTransparency();
    if (wantsRefraction && !this.refraction) {
      const mode = refractionMode();
      if (mode) this.refraction = mountRefraction(element, mode, '[data-sheet-refract]');
    } else if (!wantsRefraction && this.refraction) {
      this.refraction.destroy();
      this.refraction = null;
    }
    this.refraction?.sync([element]);
    this.refraction?.setTransparency(glass.transparency);
  }

  private applyGrabber(): void {
    const setting = this.options.grabber ?? true;
    const grabber = this.grabber;
    grabber.hidden = setting === false;
    grabber.className = 'lg-sheet__grabber';
    const config: SheetGrabberOptions = typeof setting === 'object' ? setting : {};
    const moves = this.movable && this.mode !== 'bottom';
    const cycles = moves || ((config.cycles ?? true) && this.detents.length > 1);
    if (!(grabber instanceof HTMLButtonElement)) return;
    grabber.type = 'button';
    grabber.tabIndex = cycles ? 0 : -1;
    grabber.toggleAttribute('aria-hidden', !cycles);
    grabber.onclick = (event) => {
      if (!cycles || (event.detail && this.suppressClick)) return;
      if (this.movable && this.mode !== 'bottom') {
        void this.moveTo(this.nextPlace());
        return;
      }
      const top = this.detents.length - 1;
      void this.setDetent(this.index === top ? 0 : top);
    };
    this.labelGrabber();
  }

  private labelGrabber(): void {
    const setting = this.options.grabber;
    const config: SheetGrabberOptions = typeof setting === 'object' ? setting : {};
    if (this.movable && this.mode !== 'bottom') {
      const next = this.nextPlace();
      this.grabber.removeAttribute('aria-expanded');
      this.grabber.setAttribute('aria-label', config.moveLabel?.(next) ?? MOVE_LABELS[next]);
      return;
    }
    const expanded = this.index === this.detents.length - 1;
    this.grabber.setAttribute('aria-expanded', String(expanded));
    this.grabber.setAttribute(
      'aria-label',
      expanded ? (config.collapseLabel ?? 'Make smaller') : (config.expandLabel ?? 'Make bigger'),
    );
  }

  private watchWide(): void {
    this.setMode();
  }

  /** The area the sheet lives in: the window, or its container. */
  private get viewport(): { width: number; height: number } {
    if (!this.contained) return { width: window.innerWidth, height: window.innerHeight };
    return { width: this.container.clientWidth, height: this.container.clientHeight };
  }

  private setMode(): void {
    const wide = this.options.wide;
    const { place } = this;
    let mode: WideLayout = 'bottom';
    let side: 'left' | 'right' = 'right';
    let gestures = false;
    if (place === 'left' || place === 'right') {
      mode = 'panel';
      side = place;
    } else if (place === 'center') mode = 'card';
    else if (!this.stay && isWide(wide, this.viewport.width)) {
      mode = wide?.layout ?? 'card';
      gestures = wide?.gestures === true;
      const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
      side = wide?.side ?? (rtl ? 'left' : 'right');
    }
    this.mode = mode;
    const { classList } = this.element;
    classList.toggle('lg-sheet--bottom', mode === 'bottom');
    classList.toggle('lg-sheet--card', mode === 'card');
    classList.toggle('lg-sheet--panel', mode === 'panel');
    classList.toggle('lg-sheet--wide-gestures', gestures);
    classList.toggle('lg-sheet--left', mode === 'panel' && side === 'left');
    // Put there on purpose, also on a small screen, so it leaves some of the page in sight.
    classList.toggle('lg-sheet--placed', place !== 'bottom');
    classList.toggle('lg-sheet--movable', this.movable);
    this.backdrop.classList.toggle('lg-sheet-backdrop--wide', mode !== 'bottom');
    this.peeks?.setWide(mode === 'card');
    this.applyGrabber();
  }

  // ---------------------------------------------------------------------------------------------------- places

  get placement(): SheetPlacement {
    if (this.mode === 'bottom') return 'bottom';
    if (this.mode === 'card') return 'center';
    return this.sideSign < 0 ? 'left' : 'right';
  }

  /** The places it can be dragged to, with the one it's at. */
  private get places(): readonly SheetPlacement[] {
    const { movable, placement = 'bottom' } = this.options;
    if (!movable) return [];
    if (movable === true)
      return placement === 'left' || placement === 'right' ? ['left', 'right'] : ['left', 'center', 'right', 'bottom'];
    return movable;
  }

  get movable(): boolean {
    return this.places.length > 0;
  }

  get centred(): boolean {
    return this.mode === 'card';
  }

  private nextPlace(): SheetPlacement {
    const { places, placement } = this;
    return places[(places.indexOf(placement) + 1) % places.length] ?? placement;
  }

  /** What's on screen of it, as it looks now. */
  private get visible(): { x: number; y: number; width: number; height: number } {
    const box = this.element.getBoundingClientRect();
    const room = this.contained
      ? this.container.getBoundingClientRect()
      : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const top = Math.max(box.top, room.top);
    const bottom = Math.min(box.bottom, room.bottom);
    return { x: box.left + box.width / 2, y: (top + bottom) / 2, width: box.width, height: bottom - top };
  }

  moveTo(placement: SheetPlacement, speed = { x: 0, y: 0 }): Promise<void> {
    return this.relocate(placement, speed, placement === 'bottom');
  }

  private relocate(placement: SheetPlacement, speed: { x: number; y: number }, stay: boolean): Promise<void> {
    const from = this.placement;
    const before = this.opened ? this.visible : null;
    this.liftBefore = this.lastLift;
    this.place = placement;
    this.stay = stay;
    this.setMode();
    if (!before || this.closing) return Promise.resolve();
    this.held = false;
    this.element.classList.remove('lg-sheet--dragging');
    this.measure();
    // It's in its new place at once, and drawn from where it was. So it can be caught halfway like everything else.
    this.shift.x = this.shift.y = this.shift.fade = 0;
    this.index = clamp(this.index, 0, Math.max(0, this.heightsPx.length - 1));
    this.free = null;
    if (this.spring.moving) {
      this.spring.to(this.motionTarget());
      this.paint(this.spring.value);
    } else this.spring.set(this.motionTarget());
    this.body.classList.toggle('lg-sheet__body--scrolls', this.scrolls);
    const after = this.visible;
    // Another shape can't be stretched without bending the text, so it comes in with a little fade instead.
    const reshaped = Math.abs(after.width - before.width) > 2 || Math.abs(after.height - before.height) > 2;
    const tune = this.options.springs?.move ?? SPRINGS.move;
    for (const [spring, start, velocity] of [
      [this.shiftX, before.x - after.x, speed.x],
      [this.shiftY, before.y - after.y, speed.y],
      [this.shiftFade, reshaped ? 1 : 0, 0],
    ] as const) {
      spring.tune(tune);
      spring.set(start);
      spring.to(0, velocity);
    }
    this.mark(null);
    refresh();
    if (from !== this.placement) {
      this.element.dispatchEvent(
        new CustomEvent('lg-sheet:placement', { bubbles: true, detail: { placement: this.placement } }),
      );
      this.options.onPlacement?.(this.placement, this);
    }
    return new Promise((resolve) => {
      this.arrived.push(resolve);
      this.settled();
    });
  }

  private settled(): void {
    if (this.shiftX.moving || this.shiftY.moving || this.shiftFade.moving) return;
    this.lookSoon(0);
    for (const done of this.arrived.splice(0)) done();
    if (this.opened && !this.held && !this.spring.moving && !this.closing) this.resolveMotion();
  }

  /** The place a drag of this much would take it to. */
  private placeAt(dx: number, dy: number): SheetPlacement {
    const { places, placement } = this;
    const { width, height } = this.viewport;
    const row = (['left', 'center', 'right'] as const).filter((other) => places.includes(other) || other === placement);
    const down = places.includes('bottom') && dy > height * 0.22 && dy > Math.abs(dx);
    if (down) return 'bottom';
    if (placement === 'bottom') {
      if (Math.abs(dx) > width * 0.2 && places.includes(dx < 0 ? 'left' : 'right')) return dx < 0 ? 'left' : 'right';
      return dy < -height * 0.3 && places.includes('center') ? 'center' : 'bottom';
    }
    const at = row.indexOf(placement);
    // One place for a short drag, two for one across the screen.
    const steps = Math.abs(dx) > width * 0.5 ? 2 : Math.abs(dx) > width * 0.18 ? 1 : 0;
    return row[clamp(at + Math.sign(dx) * steps, 0, row.length - 1)] ?? placement;
  }

  /** Shows where it would land, or nothing when that's where it already is. */
  private mark(placement: SheetPlacement | null): void {
    if (!placement || placement === this.placement) {
      this.spot?.classList.remove('lg-sheet-spot--on');
      return;
    }
    if (!this.spot) {
      this.spot = document.createElement('div');
      this.spot.setAttribute('aria-hidden', 'true');
      this.layer.insertBefore(this.spot, this.element);
      // Drawn once before it fades in.
      this.spot.className = 'lg-sheet-spot';
      void this.spot.offsetWidth;
    }
    this.spot.style.setProperty('--lg-sheet-width', this.options.size ?? '');
    this.spot.className = `lg-sheet-spot lg-sheet-spot--${placement} lg-sheet-spot--on`;
  }

  carry(dx: number, dy: number): void {
    if (this.closing || !this.opened) return;
    this.caught ??= { x: this.shift.x, y: this.shift.y };
    const side = this.mode === 'panel';
    // Along a side it slides; up and down it only gives a little.
    const drop = this.places.includes('bottom') || !side;
    this.shiftX.set(this.caught.x + dx);
    this.shiftY.set(
      this.caught.y + (drop ? dy : Math.sign(dy) * rubber(Math.abs(dy), this.viewport.height, this.rubber) * 0.3),
    );
    this.mark(this.placeAt(dx, dy));
  }

  put(dx: number, dy: number, vx: number, vy: number): void {
    this.held = false;
    this.caught = null;
    this.element.classList.remove('lg-sheet--dragging');
    if (this.closing || !this.opened) return;
    // Where a flick of this speed would take it.
    const to = this.placeAt(dx + vx * 0.16, dy + vy * 0.16);
    if (this.centred && to === 'center' && this.dismissible && vy > FLICK) {
      void this.close();
      return;
    }
    void this.moveTo(to, { x: vx, y: vy });
  }

  /** Card and panel without gestures have one size and no detents. */
  private get simple(): boolean {
    return this.mode !== 'bottom' && !this.element.classList.contains('lg-sheet--wide-gestures');
  }

  /** The panel moves sideways. */
  get axis(): 'x' | 'y' {
    return this.mode === 'panel' ? 'x' : 'y';
  }

  get sideSign(): 1 | -1 {
    return this.element.classList.contains('lg-sheet--left') ? -1 : 1;
  }

  // ---------------------------------------------------------------------------------------------------- readable

  /** The page behind it changed, for example because `target` scrolled. */
  private lookAgain(target?: EventTarget | null): void {
    if (target instanceof Node && this.element.contains(target)) return;
    this.pageChanged = true;
    this.lookSoon();
  }

  /** Look again at what's behind it, not more often than needed. */
  private lookSoon = (wait = 160): void => {
    if (this.looking || !this.opened) return;
    this.looking = window.setTimeout(() => {
      this.looking = 0;
      this.adapt();
    }, wait);
  };

  /** How dark the backdrop will be. */
  private get dimAtRest(): number {
    return this.blocking ? (this.options.backdrop?.dim ?? 0.3) : 0;
  }

  private get visibleArea(): DOMRect {
    const { x, y, width, height } = this.visible;
    return new DOMRect(x - width / 2, y - height / 2, width, height);
  }

  /** Where it will be once it rests, so what's on it doesn't change colour on the way there. */
  private get restingArea(): DOMRect {
    const { element } = this;
    const room = this.contained ? this.container.getBoundingClientRect() : new DOMRect(0, 0, 0, 0);
    const left = room.left + element.offsetLeft;
    if (this.mode !== 'bottom')
      return new DOMRect(left, room.top + element.offsetTop, element.offsetWidth, element.offsetHeight);
    const height = this.restingHeight();
    const bottom = this.contained ? room.bottom : window.innerHeight;
    return new DOMRect(left, bottom - height, element.offsetWidth, height);
  }

  /** The colours of text and glass in one theme, as the page's own styles make them. */
  private ink(scheme: 'light' | 'dark'): Ink {
    const probe = document.createElement('span');
    probe.style.cssText = `position:absolute;visibility:hidden;color-scheme:${scheme};color:var(--lg-sheet-text,var(--_lg-text));background-color:var(--lg-sheet-background,var(--_lg-surface))`;
    this.element.append(probe);
    const { color, backgroundColor } = getComputedStyle(probe);
    const ink = { text: brightnessOf(color), surface: brightnessOf(backgroundColor) };
    probe.remove();
    return ink;
  }

  /** The bent edge, for as long as it's open, right above the page and not cut back to float. */
  private bendEdge(): void {
    const glass = this.options.glass ?? {};
    const wanted =
      typeof glass.refraction === 'string' &&
      glass.transparency !== 0 &&
      this.opened &&
      !this.floats &&
      !below(this) &&
      !reducedTransparency();
    if (!wanted) {
      this.bend?.destroy();
      this.bend = null;
      return;
    }
    this.bend ??= mountBend(
      this.element,
      () => this.mode !== 'bottom',
      () => {
        const { refraction, refractionText, blur } = this.options.glass ?? {};
        return {
          style: typeof refraction === 'string' ? refraction : 'rim',
          text: refractionText === true,
          blur: blur ?? 20,
        };
      },
    );
    this.bend.refresh();
  }

  private adapt(): void {
    const { element } = this;
    const glass = this.options.glass ?? {};
    if (!this.opened || this.closing) return;
    if (this.pageChanged) this.bendEdge();
    this.pageChanged = false;
    const asked = clamp(
      glass.transparency ?? (Number(getComputedStyle(element).getPropertyValue('--lg-sheet-transparency')) || 14),
      0,
      100,
    );
    const wanted = 1 - asked / 100;
    const show = (tint: number) => {
      const clear = 1 - tint;
      if (tint > wanted + 0.01) element.style.setProperty('--lg-sheet-transparency', String(Math.round(clear * 100)));
      else if (glass.transparency === undefined) element.style.removeProperty('--lg-sheet-transparency');
      else element.style.setProperty('--lg-sheet-transparency', String(asked));
      // For the page's own styles: how clear it was meant to be, 0 to 1.
      element.style.setProperty('--lg-sheet-clear', (asked / 100).toFixed(2));
      this.peeks?.dress();
    };
    if (glass.adapt === false) {
      show(wanted);
      return;
    }
    const area = this.held ? this.visibleArea : this.restingArea;
    const behind = lookBehind(area, this.element, this.dimAtRest, () => this.lookSoon());
    if (!behind) {
      // Not to be known, so it keeps enough tint for any picture.
      show(Math.max(wanted, 0.55));
      return;
    }
    const own = glass.theme && glass.theme !== 'auto' ? glass.theme : null;
    const usual = matchMedia('(prefers-color-scheme: dark)').matches && this.pageIsDark() ? 'dark' : 'light';
    const now = own ?? this.scheme ?? usual;
    const inks = own ? { [own]: this.ink(own) } : { light: this.ink('light'), dark: this.ink('dark') };
    const { scheme, tint } = judge(behind, inks, wanted, now);
    if (!own) {
      this.scheme = scheme === usual ? null : scheme;
      element.style.colorScheme = this.scheme ?? '';
    }
    show(tint);
  }

  /** Whether the page itself follows the system into the dark. */
  private pageIsDark(): boolean {
    return getComputedStyle(this.container).colorScheme.includes('dark');
  }

  // ---------------------------------------------------------------------------------------------------- content

  update(): void {
    const { content } = this.options;
    const next = typeof content === 'function' ? content(this) : content;
    if (typeof next === 'string') {
      if (this.shown !== null || this.content.textContent !== next) this.content.textContent = next;
      this.shown = null;
    } else if (next !== this.shown || next.parentElement !== this.content) {
      this.content.replaceChildren(next);
      this.shown = next;
    }
    this.peeks?.refresh();
    this.remeasure();
  }

  // ---------------------------------------------------------------------------------------------------- geometry

  /** Heights (or the panel's width) it can rest at, smallest first. */
  heights(): readonly number[] {
    return this.heightsPx;
  }

  private measure(): void {
    if (!this.element.isConnected) return;
    const { height: viewport, width } = this.viewport;
    if (this.contained && this.opened) this.layer.style.setProperty('--lg-sheet-vh', `${viewport}px`);
    if (this.place === 'bottom' && !this.stay && isWide(this.options.wide, width) !== (this.mode !== 'bottom'))
      this.setMode();
    if (this.mode === 'panel') {
      const panel = this.element.offsetWidth;
      this.full = panel;
      this.heightsPx = [panel];
      return;
    }
    const full = this.element.offsetHeight || viewport * 0.9;
    this.full = full;
    this.corner = this.floats ? parseFloat(getComputedStyle(this.element).borderTopLeftRadius) || 0 : 0;
    if (this.simple) {
      this.heightsPx = [full];
      return;
    }
    const fitHeight = () => {
      const padding = parseFloat(getComputedStyle(this.body).paddingBottom) || 0;
      return this.body.offsetTop + this.content.offsetHeight + padding;
    };
    const heights = this.detents.map((detent) => {
      let px: number;
      if (detent === 'large') px = full;
      else if (detent === 'medium') px = Math.round(viewport * 0.56);
      else if (detent === 'fit') px = fitHeight();
      else if (typeof detent === 'number') px = detent;
      else if (typeof detent === 'function') px = detent(viewport);
      else px = (parseFloat(detent) / 100) * viewport;
      return Math.round(clamp(px, 40, full));
    });
    // Keep them in order even when, say, the content is taller than the medium height.
    for (let i = 1; i < heights.length; i++) heights[i] = Math.max(heights[i], heights[i - 1]);
    this.heightsPx = heights;
    // Fewer detents than before (setOptions while open): rest at the tallest that's left.
    if (this.index > heights.length - 1) {
      this.index = heights.length - 1;
      this.free = null;
    }
  }

  private remeasure(snap = false): void {
    if (!this.opened || this.closing) return;
    this.measure();
    if (this.held) return;
    const target = this.motionTarget();
    this.labelGrabber();
    this.body.classList.toggle('lg-sheet__body--scrolls', this.scrolls);
    if (this.spring.target !== target) {
      if (this.spring.moving) {
        this.spring.to(target);
        this.paint(this.spring.value);
      } else if (snap) this.spring.set(target);
      else {
        this.spring.tune(this.options.springs?.detent ?? SPRINGS.detent);
        this.spring.to(target);
      }
    } else this.paint(this.spring.value);
  }

  nearest(value: number): number {
    let best = 0;
    this.heightsPx.forEach((height, index) => {
      if (Math.abs(height - value) < Math.abs(this.heightsPx[best] - value)) best = index;
    });
    return best;
  }

  get value(): number {
    return this.spring.value;
  }

  get atTop(): boolean {
    return this.index === this.heightsPx.length - 1 && Math.abs(this.spring.value - this.heightsPx[this.index]) < 2;
  }

  // ---------------------------------------------------------------------------------------------------- painting

  paint(value: number): void {
    const { element } = this;
    const top = this.heightsPx.at(-1) ?? this.full;
    const first = this.heightsPx[0] ?? top;
    const lift = this.stackLift;
    const { x: sx, y: sy, fade } = this.shift;
    const small = (1 - 0.05 * lift) * (1 - 0.05 * fade);
    const shrink = small === 1 ? '' : ` scale(${small})`;
    const seen = 1 - 0.45 * clamp(fade, 0, 1);
    if (this.mode === 'panel') {
      const off = Math.max(0, this.full - value) * this.sideSign;
      element.style.transform = `translate3d(${off + sx}px, ${sy}px, 0)${shrink}`;
      element.style.opacity = seen === 1 ? '' : String(seen);
    } else if (this.simple) {
      const p = clamp(value / Math.max(1, this.full), 0, 1.2);
      element.style.transform = `translate3d(${sx}px, ${(1 - Math.min(p, 1)) * 28 - 10 * lift + sy}px, 0) scale(${(0.94 + 0.06 * p - 0.05 * lift) * (1 - 0.05 * fade)})`;
      element.style.opacity = String(clamp(p * 1.6, 0, 1) * (1 - 0.25 * lift) * seen);
    } else {
      const offset = Math.max(0, this.full - value);
      element.style.transform = `translate3d(${sx}px, ${offset - 10 * lift + sy}px, 0)${shrink}`;
      element.style.opacity = lift || fade ? String((1 - 0.25 * lift) * seen) : '';
    }

    // The backdrop follows how modal the sheet is at this height.
    let modal = 0;
    if (this.options.modal !== false) modal = clamp(value / Math.max(1, first), 0, 1);
    else if (this.options.modalFrom !== undefined && !this.simple) {
      const at = clamp(this.options.modalFrom, 0, this.heightsPx.length - 1);
      const from = at > 0 ? this.heightsPx[at - 1] : 0;
      modal = clamp((value - from) / Math.max(1, this.heightsPx[at] - from), 0, 1);
    } else if (this.options.modalFrom !== undefined) modal = clamp(value / Math.max(1, first), 0, 1);
    this.backdrop.style.opacity = String(modal * (this.options.backdrop?.dim ?? 0.3));
    this.backdrop.classList.toggle('lg-sheet-backdrop--live', modal > 0.01);
    const dimmed = modal * (this.options.backdrop?.dim ?? 0.3);

    // The page behind (or the sheet below) steps back while the top sheet rises to its tallest height.
    let pageLift = 0;
    const from = this.heightsPx.length > 1 ? this.heightsPx[this.heightsPx.length - 2] : 0;
    // The last stretch to the top: 0 at the height before it, 1 when it's there.
    const reaches = !this.simple && this.mode !== 'panel' && top >= this.full - 2;
    const last = reaches ? clamp((value - from) / Math.max(1, top - from), 0, 1) : 0;
    this.paintFloat(value, this.heightsPx.length > 1 ? last : Number(reaches));
    if (topSheet() === this) {
      const stepBack = this.stepBackOptions;
      if (stepBack?.start === 'open')
        pageLift = clamp(value / Math.max(1, reaches || this.simple ? this.full : top), 0, 1);
      else if (stepBack) pageLift = last;
      // Moved to another place, it goes on from how far back the page was.
      if (stepBack && fade > 0) pageLift += (this.liftBefore - pageLift) * clamp(fade, 0, 1);
      this.lastLift = pageLift;
      const under = below(this);
      if (under) under.stepBack(pageLift);
      else paintPage(pageLift, stepBack);
    }

    this.bend?.place(dimmed, this.options.backdrop?.color ?? '#000');
    this.lookSoon();
    const offset = Math.max(0, this.full - value);
    element.classList.toggle('lg-sheet--at-top', value >= top - 2 && this.heightsPx.length > 0);
    this.peeks?.place(this.mode === 'bottom' ? offset : 0, value / Math.max(1, top));
    const progress = value <= first ? value / Math.max(1, first) : 1 + (value - first) / Math.max(1, top - first);
    this.options.onPaint?.({
      height: value,
      offset,
      progress: Number.isFinite(progress) ? progress : 0,
      lift: pageLift,
      element,
    });
  }

  private get floats(): boolean {
    return Boolean(this.options.float) && this.mode === 'bottom' && !this.peeks;
  }

  /**
   * Floating: the sheet keeps its width, so nothing on it moves, and its edges are cut back instead. `grown` is 0
   * while it floats and 1 when it reaches the edges.
   */
  private paintFloat(value: number, grown: number): void {
    const { element, floats } = this;
    const rim = element.querySelector<HTMLElement>(':scope > .lg-sheet__rim');
    element.classList.toggle('lg-sheet--floating', floats);
    if (!floats) {
      if (element.style.clipPath) {
        element.style.clipPath = '';
        if (rim) rim.style.cssText = '';
      }
      this.shade?.remove();
      this.shade = null;
      return;
    }
    const { float } = this.options;
    const { gap = 10, radius = this.corner + 8 } = typeof float === 'object' ? float : {};
    element.style.setProperty('--_lg-float-gap', `${gap}px`);
    const space = gap * (1 - grown);
    const top = radius + (this.corner - radius) * grown;
    const bottom = radius * (1 - grown);
    // What hangs below the screen is cut off too, so the lower corners are where it seems to end.
    const under = Math.max(0, this.full - value) + space;
    element.style.clipPath = `inset(0 ${space}px ${under}px ${space}px round ${top}px ${top}px ${bottom}px ${bottom}px)`;
    if (rim) {
      rim.style.inset = `0 ${space}px ${under}px ${space}px`;
      rim.style.borderRadius = `${top}px ${top}px ${bottom}px ${bottom}px`;
    }
    if (!this.shade) {
      this.shade = document.createElement('div');
      this.shade.className = 'lg-sheet-shade';
      this.layer.insertBefore(this.shade, element);
    }
    const shade = this.shade.style;
    shade.width = `${Math.max(0, element.offsetWidth - space * 2)}px`;
    shade.height = `${Math.max(0, value - space)}px`;
    shade.borderRadius = `${top}px ${top}px ${bottom}px ${bottom}px`;
    shade.transform = `translate3d(${this.shift.x}px, ${this.shift.y - space}px, 0)`;
    shade.opacity = element.style.opacity || '1';
  }

  private get stepBackOptions(): SheetStepBackOptions | null {
    const setting = this.options.stepBack ?? this.options.modal !== false;
    if (setting === false) return null;
    const options = setting === true ? {} : setting;
    // In a container, what steps back by default is the container's other content, not the whole page.
    if (this.contained && !options.targets) {
      const layer = this.layer;
      return {
        ...options,
        targets: () =>
          [...this.container.children].filter(
            (child): child is HTMLElement => child !== layer && child instanceof HTMLElement,
          ),
      };
    }
    return options;
  }

  /** A sheet in a container blocks only the container, never the page around it. */
  get scope(): HTMLElement | null {
    return this.contained ? this.container : null;
  }

  repaint(): void {
    this.stackLift = 0;
    this.paint(this.spring.value);
  }

  stepBack(lift: number): void {
    if (lift === this.stackLift) return;
    this.stackLift = lift;
    this.paint(this.spring.value);
  }

  // ---------------------------------------------------------------------------------------------------- state

  get detent(): number {
    return this.index;
  }

  get isOpen(): boolean {
    return this.opened && !this.closing;
  }

  get wide(): boolean {
    return this.mode !== 'bottom';
  }

  get blocking(): boolean {
    if (!this.opened || this.closing) return false;
    if (this.options.modal !== false) return true;
    const from = this.options.modalFrom;
    return from !== undefined && (this.simple || this.index >= from);
  }

  get canDrag(): boolean {
    return !this.simple || this.mode === 'panel';
  }

  get handle(): string | undefined {
    return this.options.handle;
  }

  get rubber(): number {
    return this.options.rubberBand ?? 0.55;
  }

  get canDismiss(): boolean {
    return this.dismissible;
  }

  get peekSwipe(): Peeks | null {
    return this.peeks?.swipes ? this.peeks : null;
  }

  // ---------------------------------------------------------------------------------------------------- motion

  open(detent?: number): Promise<void> {
    const index = clamp(Math.round(detent ?? this.options.initial ?? 0), 0, this.detents.length - 1);
    const reopening = this.closing !== null;
    if (reopening) {
      // Opened again while closing: turn around from where it is.
      this.closing = null;
      this.resolveClose?.();
      this.resolveClose = null;
      this.backdrop.style.pointerEvents = '';
    }
    if (!this.opened) {
      this.opened = true;
      this.pageChanged = true;
      this.returnFocus = document.activeElement;
      const layer = this.layer;
      layer.append(this.backdrop, this.element);
      this.peeks?.mount(layer);
      this.resizeObserver.observe(this.content);
      this.resizeObserver.observe(this.element);
      if (this.contained) this.resizeObserver.observe(this.container);
      this.measure();
      this.spring.set(0);
      wantsScrollLock(this, this.options.lockScroll !== false && !this.contained);
      push(this);
      this.element.dispatchEvent(new CustomEvent('lg-sheet:open', { bubbles: true }));
      this.options.onOpen?.(this);
      requestAnimationFrame(() => {
        if (!this.isOpen || (this.blocking && topSheet() !== this)) return;
        if (!this.blocking && this.options.modal === false) return;
        const focus = this.element.querySelector<HTMLElement>('[autofocus]');
        (focus ?? this.element).focus({ preventScroll: true });
      });
      const done = this.settle(index, 0, 'open');
      // Before it's in sight, so it comes in with the right colours.
      this.adapt();
      return done;
    }
    return reopening ? this.settle(index, undefined, 'open') : this.settle(index);
  }

  setDetent(index: number): Promise<void> {
    if (!this.isOpen) return this.open(index);
    return this.settle(clamp(Math.round(index), 0, this.detents.length - 1));
  }

  expand(): Promise<void> {
    return this.setDetent(this.detents.length - 1);
  }

  /** The height it rests at now: its detent, or where it was let go. */
  private restingHeight(): number {
    const low = this.heightsPx[0] ?? 0;
    const high = this.heightsPx.at(-1) ?? low;
    return this.free === null ? (this.heightsPx[this.index] ?? 0) : clamp(this.free, low, high);
  }

  private motionTarget(): number {
    return this.simple || this.mode === 'panel' ? this.full : this.restingHeight();
  }

  settle(index: number, velocity?: number, kind: 'open' | 'detent' = 'detent', at?: number): Promise<void> {
    const changed = index !== this.index;
    this.free = at === undefined ? null : at;
    this.index = clamp(index, 0, Math.max(0, this.heightsPx.length - 1));
    if (this.simple) this.index = clamp(index, 0, this.detents.length - 1);
    this.labelGrabber();
    this.body.classList.toggle('lg-sheet__body--scrolls', this.scrolls);
    this.spring.tune(this.options.springs?.[kind] ?? SPRINGS[kind]);
    const done = this.waitForRest();
    this.spring.to(this.motionTarget(), velocity);
    refresh();
    if (changed) {
      this.element.dispatchEvent(new CustomEvent('lg-sheet:detent', { bubbles: true, detail: { index: this.index } }));
      this.options.onDetent?.(this.index, this);
    }
    return done;
  }

  /** The content scrolls at the tallest detent (or always when there is only one). */
  private get scrolls(): boolean {
    return this.simple || this.mode === 'panel' || this.index === this.heightsPx.length - 1;
  }

  private waitForRest(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private rested(value: number): void {
    this.lookSoon(0);
    if (this.closing && value <= 0.5) {
      this.finishClose();
      return;
    }
    this.resolveMotion();
  }

  private resolveMotion(): void {
    for (const done of this.waiters.splice(0)) done();
  }

  close(velocity?: number): Promise<void> {
    if (!this.opened) return Promise.resolve();
    if (this.closing) return this.closing;
    this.closing = new Promise((resolve) => {
      this.resolveClose = resolve;
    });
    const closing = this.closing;
    // A drag in progress ends here, or its next move would stop the closing spring.
    this.held = false;
    this.element.classList.remove('lg-sheet--dragging');
    this.backdrop.style.pointerEvents = 'none';
    refresh();
    this.spring.tune(this.options.springs?.close ?? SPRINGS.close);
    if (reducedMotion()) this.spring.set(0);
    this.spring.to(0, velocity);
    return closing;
  }

  private finishClose(): void {
    this.spring.stop();
    const resolve = this.resolveClose;
    this.closing = null;
    this.resolveClose = null;
    this.resolveMotion();
    this.detach();
    resolve?.();
    if (this.returnFocus instanceof HTMLElement && this.returnFocus.isConnected) {
      this.returnFocus.focus({ preventScroll: true });
    }
    // What had it may be gone by now. A sheet that blocks the page needs it, for Escape and the Tab key.
    const under = topSheet();
    if (under?.blocking && !under.element.contains(document.activeElement))
      under.element.focus({ preventScroll: true });
    this.element.dispatchEvent(new CustomEvent('lg-sheet:close', { bubbles: true }));
    this.options.onClose?.(this);
  }

  private detach(): void {
    if (!this.opened) return;
    this.opened = false;
    this.bend?.destroy();
    this.bend = null;
    this.resizeObserver.disconnect();
    this.backdrop.style.pointerEvents = '';
    if (topSheet() === this) {
      const under = below(this);
      if (under) under.stepBack(0);
      else paintPage(0, null);
    }
    // Out of the layer first, so the layer can go once it's empty.
    this.peeks?.unmount();
    for (const spring of [this.shiftX, this.shiftY, this.shiftFade]) spring.stop();
    this.shift.x = this.shift.y = this.shift.fade = 0;
    this.settled();
    this.spot?.remove();
    this.spot = null;
    this.shade?.remove();
    this.shade = null;
    this.element.remove();
    this.backdrop.remove();
    wantsScrollLock(this, false);
    remove(this);
  }

  destroy(): void {
    this.spring.stop();
    clearTimeout(this.looking);
    const wasOpen = this.opened;
    this.detach();
    this.listeners.abort();
    this.detachGestures();
    this.stopKeyboard();
    this.peeks?.destroy();
    this.refraction?.destroy();
    this.bend?.destroy();
    this.rims.destroy();
    const resolve = this.resolveClose;
    this.closing = null;
    this.resolveClose = null;
    resolve?.();
    this.resolveMotion();
    if (wasOpen) this.options.onClose?.(this);
  }

  // ---------------------------------------------------------------------------------------------------- gestures

  suppressClick = false;

  hold(): void {
    if (this.closing) return;
    this.held = true;
    this.spring.stop();
    // Caught on its way to another place: it stops where it is.
    this.shiftX.stop();
    this.shiftY.stop();
    this.element.classList.add('lg-sheet--dragging');
  }

  drag(value: number): void {
    if (this.closing || !this.opened) return;
    const top = this.mode === 'panel' || this.simple ? this.full : (this.heightsPx.at(-1) ?? this.full);
    const bottom = this.dismissible ? 0 : (this.heightsPx[0] ?? 0);
    const dimension = this.full || this.viewport.height;
    let next = value;
    if (value > top) next = top + rubber(value - top, dimension, this.rubber);
    else if (value < bottom) next = bottom - rubber(bottom - value, dimension, this.rubber);
    this.spring.set(Math.max(0, next));
  }

  release(velocity: number, project: (velocity: number) => number, duration = Number.POSITIVE_INFINITY): void {
    this.held = false;
    this.element.classList.remove('lg-sheet--dragging');
    if (this.closing || !this.opened) return;
    const value = this.spring.value;
    const projected = value + project(velocity);
    const smallest = this.heightsPx[0] ?? this.full;
    const top = this.heightsPx.length - 1;
    // A quick flick always goes all the way: down closes it (or drops it to its lowest height when it can't be
    // closed), up takes it to its full height.
    const way = this.options.flick ?? 'ends';
    const flick = way !== 'none' && (Math.abs(velocity) > FLICK || (Math.abs(velocity) > QUICK && duration < QUICK_MS));
    const single = this.mode === 'panel' || this.simple;
    if (flick && way === 'next' && !single) {
      // One height on from where it was let go, or closed from the lowest.
      const next =
        velocity > 0
          ? this.heightsPx.findIndex((height) => height > value + 2)
          : this.heightsPx.findLastIndex((height) => height < value - 2);
      if (next >= 0) void this.settle(next, velocity);
      else if (velocity > 0) void this.settle(top, velocity);
      else if (this.dismissible) void this.close(velocity);
      else void this.settle(0, velocity);
      return;
    }
    if (flick && velocity < 0) {
      if (this.dismissible) void this.close(velocity);
      else void this.settle(0, velocity);
      return;
    }
    if (flick && velocity > 0) {
      void this.settle(single ? 0 : top, velocity);
      return;
    }
    if (this.dismissible && projected < smallest * 0.5) {
      void this.close(velocity);
      return;
    }
    if (this.mode === 'panel' || this.simple) {
      void this.settle(0, velocity);
      return;
    }
    if (this.options.stops === 'detents') {
      void this.settle(this.nearest(projected), velocity);
      return;
    }
    // Anywhere: it comes to rest where the flick would carry it, between the lowest and highest detent. Close to a
    // detent it settles on it, so the usual heights are easy to hit.
    // It only coasts a little, so it stops close to where the finger let go.
    const low = this.heightsPx[0] ?? 0;
    const high = this.heightsPx.at(-1) ?? low;
    const target = clamp(value + project(velocity) * 0.2, low, high);
    const index = this.nearest(target);
    if (Math.abs(this.heightsPx[index] - target) < 24) void this.settle(index, velocity);
    else void this.settle(index, velocity, 'detent', Math.round(target));
  }

  /** A wheel or trackpad step: one detent per gesture. */
  step(direction: 1 | -1): boolean {
    if (this.simple || this.mode === 'panel') return false;
    const next = this.index + direction;
    if (next < 0 || next >= this.heightsPx.length) return false;
    if (direction < 0 && this.body.scrollTop > 0) return false;
    void this.settle(next);
    return true;
  }

  // ---------------------------------------------------------------------------------------------------- keys

  dismiss(): void {
    if (this.dismissible) void this.close();
  }

  private onKey(event: KeyboardEvent): void {
    // A second Escape while this one is still on its way out is meant for the sheet below it.
    if (event.key === 'Escape' && this.closing && !event.defaultPrevented) {
      event.stopPropagation();
      below(this)?.dismiss();
      return;
    }
    if (event.key === 'Escape' && this.dismissible && !event.defaultPrevented) {
      event.stopPropagation();
      void this.close();
      return;
    }
    if (event.target === this.grabber && this.movable) {
      const to = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'bottom', ArrowUp: 'center' } as const)[
        event.key as 'ArrowLeft'
      ];
      if (to && to !== this.placement && this.places.includes(to)) {
        event.preventDefault();
        void this.moveTo(to);
        return;
      }
    }
    if (event.key !== 'Tab' || !this.blocking) return;
    const focusable = Array.from(this.element.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (element) => element.offsetParent !== null && !element.closest('[inert]'),
    );
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.element)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

function rubber(pull: number, dimension: number, coefficient: number): number {
  if (coefficient <= 0) return 0;
  return (1 - 1 / ((coefficient * pull) / dimension + 1)) * dimension;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const isElement = (value: Element | null): value is Element => value !== null;
const reducedTransparency = (): boolean => matchMedia('(prefers-reduced-transparency: reduce)').matches;

/** Creates a sheet and, unless `open: false`, opens it. */
export function mountLiquidGlassSheet(options: LiquidGlassSheetOptions): LiquidGlassSheet {
  return new Sheet(options);
}

export type { Sheet as SheetInternals };
