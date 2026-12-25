// What open sheets share: the layer they live in, the order they're stacked in, the page behind (made inert, kept from
// scrolling, stepped back) and the stylesheet-independent bits of that.

import type { SheetStepBackOptions } from './types.js';

/** What the layer needs from a sheet. */
export interface StackedSheet {
  readonly element: HTMLElement;
  /** Whether it blocks the page right now. */
  readonly blocking: boolean;
  /** Repaint after the stack changed. */
  repaint(): void;
  /** Close it the way Escape does, if it can be closed. */
  dismiss(): void;
  /** The sheet above it rose to `lift` (0…1): step back like the page does. */
  stepBack(lift: number): void;
  /** The container it's modal within, or null for the whole page. */
  readonly scope: HTMLElement | null;
}

const stack: StackedSheet[] = [];
const layers = new Map<HTMLElement, HTMLElement>();

export function layerIn(container: HTMLElement): HTMLElement {
  let layer = layers.get(container);
  if (!layer?.isConnected) {
    layer = document.createElement('div');
    layer.className = 'lg-sheet-layer';
    container.append(layer);
    layers.set(container, layer);
  }
  return layer;
}

function dropEmptyLayers(): void {
  for (const [container, layer] of layers) {
    if (layer.childElementCount) continue;
    layer.remove();
    layers.delete(container);
  }
}

export const stacked = (): readonly StackedSheet[] => stack;
export const topSheet = (): StackedSheet | undefined => stack.at(-1);
export const below = (sheet: StackedSheet): StackedSheet | undefined => stack[stack.indexOf(sheet) - 1];

export function push(sheet: StackedSheet): void {
  if (!stack.includes(sheet)) stack.push(sheet);
  refresh();
}

export function remove(sheet: StackedSheet): void {
  const index = stack.indexOf(sheet);
  if (index >= 0) stack.splice(index, 1);
  sheet.element.inert = false;
  if (!stack.length) paintPage(0, null);
  refresh();
  for (const other of stack) other.repaint();
  dropEmptyLayers();
}

/** Inert, aria-modal and scroll locking follow the stack: only the top blocking sheet is usable. */
export function refresh(): void {
  const blocking = stack.filter((sheet) => sheet.blocking);
  const top = blocking.at(-1);
  for (const sheet of stack) {
    const covered = top !== undefined && stack.indexOf(sheet) < stack.indexOf(top);
    sheet.element.inert = covered;
    if (sheet === top) sheet.element.setAttribute('aria-modal', 'true');
    else sheet.element.removeAttribute('aria-modal');
  }
  setPageInert(top !== undefined, top?.scope ?? null);
  if (top && stack.some((sheet) => sheet.blocking && lockWanted.has(sheet))) lockScroll();
  else unlockScroll();
}

// ---------------------------------------------------------------------------------------------- the page behind

const inerted = new Set<HTMLElement>();

function setPageInert(on: boolean, scope: HTMLElement | null): void {
  for (const element of inerted) element.inert = false;
  inerted.clear();
  if (!on) return;
  const keep = new Set(layers.values());
  // A sheet in a container makes the container's other content inert; one on the page, the page's.
  for (const element of Array.from((scope ?? document.body).children) as HTMLElement[]) {
    if (keep.has(element) || [...keep].some((layer) => element.contains(layer))) continue;
    if (element.inert || element instanceof HTMLScriptElement || element instanceof HTMLStyleElement) continue;
    element.inert = true;
    inerted.add(element);
  }
}

const lockWanted = new WeakSet<StackedSheet>();
export function wantsScrollLock(sheet: StackedSheet, on: boolean): void {
  if (on) lockWanted.add(sheet);
  else lockWanted.delete(sheet);
}

// iOS Safari ignores overflow: hidden on the page, so the body is pinned at its current offset and put back exactly
// there when the last sheet lets go.
let lockedAt = -1;
let saved = '';
function lockScroll(): void {
  if (lockedAt >= 0) return;
  lockedAt = window.scrollY;
  const body = document.body.style;
  saved = body.cssText;
  body.position = 'fixed';
  body.top = `-${lockedAt}px`;
  body.left = '0';
  body.right = '0';
  body.overflow = 'hidden';
}
function unlockScroll(): void {
  if (lockedAt < 0) return;
  const y = lockedAt;
  lockedAt = -1;
  document.body.style.cssText = saved;
  window.scrollTo({ top: y, behavior: 'instant' });
}

const painted = new Map<HTMLElement, string>();
let lastLift = 0;

/** Forget how the page looked, after the options for it changed. */
export function resetPage(): void {
  paintPage(0, null);
}

/**
 * The page steps back as the bottom sheet rises to its tallest detent (0…1). Only `transform` changes from frame to
 * frame: what steps back, its corners and clipping are set once when it starts, because changing those repaints the
 * whole page.
 */
export function paintPage(lift: number, options: SheetStepBackOptions | null): void {
  if (lift === lastLift && (lift === 0 || options)) return;
  lastLift = lift;
  const root = document.documentElement;
  if (lift <= 0.001 || !options) {
    for (const [element, style] of painted) element.style.cssText = style;
    painted.clear();
    moved = { scale: 1, y: 0 };
    root.classList.remove('lg-sheet-stepped-back');
    return;
  }
  const { scale = 0.065, offset = 12, radius = 12, dim = 0, tilt = 0 } = options;
  if (!painted.size) {
    for (const element of stepBackTargets(options)) {
      painted.set(element, element.style.cssText);
      // Steps back around what's on screen, not the top of a long page. While the page is pinned for the scroll
      // lock, window.scrollY reads 0; the page's real offset is lockedAt.
      const scrolled = lockedAt >= 0 ? lockedAt : window.scrollY;
      const top = element.getBoundingClientRect().top + scrolled;
      element.style.transformOrigin =
        getComputedStyle(element).position === 'fixed' ? '50% 50%' : `50% ${scrolled + window.innerHeight / 2 - top}px`;
      element.style.willChange = 'transform';
      if (radius) {
        element.style.borderRadius = `${radius}px`;
        element.style.overflow = 'clip';
      }
    }
    root.classList.add('lg-sheet-stepped-back');
  }
  moved = { scale: 1 - lift * scale, y: lift * offset };
  // Leaning back needs a distance to be seen from, or it would only look squashed.
  const lean = tilt ? `perspective(${Math.round(window.innerHeight * 1.4)}px) ` : '';
  const transform = `${lean}translate3d(0, ${lift * offset}px, 0) scale(${1 - lift * scale})${tilt ? ` rotateX(${lift * tilt}deg)` : ''}`;
  for (const element of painted.keys()) {
    element.style.transform = transform;
    if (dim) element.style.filter = `brightness(${1 - lift * dim})`;
  }
}

/** How far the page has stepped back now: its size, and how much lower it is. */
export const pageMove = (): { scale: number; y: number } => moved;
let moved = { scale: 1, y: 0 };

function stepBackTargets(options: SheetStepBackOptions): HTMLElement[] {
  const { targets } = options;
  if (typeof targets === 'function') return [...targets()];
  if (typeof targets === 'string') return Array.from(document.querySelectorAll<HTMLElement>(targets));
  const marked = Array.from(document.querySelectorAll<HTMLElement>('[data-sheet-page]'));
  if (marked.length) return marked;
  const keep = new Set(layers.values());
  return (Array.from(document.body.children) as HTMLElement[]).filter(
    (element) =>
      !keep.has(element) &&
      !(element instanceof HTMLScriptElement || element instanceof HTMLStyleElement) &&
      getComputedStyle(element).position !== 'fixed',
  );
}
