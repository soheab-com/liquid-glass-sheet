// Dragging the sheet. A drag follows the finger 1:1, gives like a rubber band past the ends, and on release hands its
// speed to the spring, landing on the detent a flick of that speed would reach. Inside scrolling content the drag and
// the scroll hand over at the top, like iOS: pulling down at the top moves the sheet, anything else scrolls.

import type { Peeks } from './peeks.js';
import { project, VelocityTracker } from './spring.js';

export interface GestureHost {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  readonly axis: 'x' | 'y';
  /** The panel's side: 1 right, -1 left. */
  readonly sideSign: 1 | -1;
  readonly isOpen: boolean;
  readonly canDrag: boolean;
  /** Resting at its tallest detent. */
  readonly atTop: boolean;
  readonly value: number;
  readonly peekSwipe: Peeks | null;
  /** It can be dragged to another place, and sits in the middle now. */
  readonly movable: boolean;
  readonly centred: boolean;
  /** Extra drag handles inside the content. */
  readonly handle: string | undefined;
  suppressClick: boolean;
  hold(): void;
  drag(value: number): void;
  /** `duration` is how long the drag lasted, in milliseconds. */
  release(velocity: number, project: (velocity: number) => number, duration?: number): void;
  /** Following the pointer to another place, by this much since it began. */
  carry(dx: number, dy: number): void;
  /** Let go: on to the place it was carried to, or back. Speed in px per second. */
  put(dx: number, dy: number, vx: number, vy: number): void;
  step(direction: 1 | -1): boolean;
  nearest(value: number): number;
  settle(index: number, velocity?: number): Promise<void>;
}

/** Things that handle their own pointer moves. */
const IGNORE = 'input, textarea, select, [contenteditable], [data-sheet-no-drag]';
/** On touch a text field doesn't need its drags (there's no text to select by dragging), so a sheet drag can start on one. */
const IGNORE_TOUCH =
  'textarea, select, [contenteditable], [data-sheet-no-drag], input[type="range"], input[type="color"]';
const HANDLE = '.lg-sheet__grabber, .lg-sheet__bar';
const SLOP = 7;

export function attachGestures(host: GestureHost): () => void {
  const { element, body } = host;
  const tracker = new VelocityTracker();
  const sideways = new VelocityTracker();
  const listeners = new AbortController();
  const { signal } = listeners;
  let pointer = -1;
  let startX = 0;
  let startY = 0;
  let startValue = 0;
  let mode: 'pending' | 'sheet' | 'peek' | 'move' | 'none' = 'none';
  const upright = new VelocityTracker();
  let fromHandle = false;
  let began = 0;

  /** Distance moved towards "more sheet": up for a bottom sheet, inwards for a panel. */
  const along = (event: PointerEvent): number =>
    host.axis === 'x' ? (startX - event.clientX) * host.sideSign : startY - event.clientY;
  const across = (event: PointerEvent): number => (host.axis === 'x' ? event.clientY - startY : event.clientX - startX);

  /** Whether a drag that way carries the sheet to another place, instead of closing, resizing or scrolling. */
  const carries = (main: number, cross: number): boolean => {
    if (!host.movable) return false;
    const level = Math.abs(cross) > Math.abs(main);
    // Along a side: inwards from anywhere on it. Outwards still closes it.
    if (host.axis === 'x') return level ? fromHandle : main > 0;
    return fromHandle && (host.centred || level);
  };

  const move = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return;
    if (!host.isOpen) {
      stop();
      return;
    }
    if (mode === 'pending') {
      const main = along(event);
      const cross = across(event);
      if (Math.abs(main) < SLOP && Math.abs(cross) < SLOP) return;
      if (carries(main, cross)) {
        mode = 'move';
        host.suppressClick = true;
        host.hold();
        try {
          element.setPointerCapture(event.pointerId);
        } catch {}
        window.getSelection()?.removeAllRanges();
        startX = event.clientX;
        startY = event.clientY;
        sideways.reset();
        upright.reset();
      } else if (Math.abs(cross) > Math.abs(main)) {
        // Sideways on a bottom sheet: a swipe between items when there are peeks, otherwise not ours.
        if (host.axis === 'y' && host.peekSwipe?.canStart()) {
          mode = 'peek';
          try {
            element.setPointerCapture(event.pointerId);
          } catch {}
          startX = event.clientX;
          sideways.reset();
          host.peekSwipe.begin();
          window.getSelection()?.removeAllRanges();
          host.suppressClick = true;
        } else {
          stop();
          return;
        }
      } else {
        const scrolled = body.scrollTop > 0;
        const scrolls = body.scrollHeight > body.clientHeight + 1;
        // In content at the tallest detent, scrolling wins unless pulling down from the top.
        if (!fromHandle && host.atTop && scrolls && (main > 0 || scrolled)) {
          stop();
          return;
        }
        if (!host.canDrag) {
          stop();
          return;
        }
        mode = 'sheet';
        host.suppressClick = true;
        host.hold();
        began = event.timeStamp;
        // Keep getting the moves and the release even when a mouse leaves the window.
        try {
          element.setPointerCapture(event.pointerId);
        } catch {}
        window.getSelection()?.removeAllRanges();
        startX = event.clientX;
        startY = event.clientY;
        startValue = host.value;
      }
    }
    if (mode === 'sheet') {
      event.preventDefault();
      tracker.add(along(event) + startValue);
      host.drag(startValue + along(event));
    } else if (mode === 'peek') {
      event.preventDefault();
      sideways.add(event.clientX);
      host.peekSwipe?.drag(event.clientX - startX);
    } else if (mode === 'move') {
      event.preventDefault();
      sideways.add(event.clientX);
      upright.add(event.clientY);
      host.carry(event.clientX - startX, event.clientY - startY);
    }
  };

  const end = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return;
    const was = mode;
    stop();
    if (was === 'sheet') {
      host.release(event.type === 'pointercancel' ? 0 : tracker.velocity, project, event.timeStamp - began);
    } else if (was === 'peek') host.peekSwipe?.release(event.clientX - startX, sideways.velocity);
    else if (was === 'move') {
      if (event.type === 'pointercancel') host.put(0, 0, 0, 0);
      else host.put(event.clientX - startX, event.clientY - startY, sideways.velocity, upright.velocity);
    }
  };

  // Moves are followed on the window, so a drag that leaves the sheet keeps going.
  const stop = (): void => {
    pointer = -1;
    mode = 'none';
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  };

  element.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || !host.isOpen) return;
      // A touch whose end never arrived (iOS can drop it) mustn't leave the sheet held: start clean and settle.
      if (pointer !== -1) {
        const was = mode;
        stop();
        if (was === 'sheet') host.release(0, () => 0);
        else if (was === 'peek') host.peekSwipe?.release(0, 0);
        else if (was === 'move') host.put(0, 0, 0, 0);
      }
      host.suppressClick = false;
      const target = event.target as Element;
      if (target.closest(event.pointerType === 'touch' ? IGNORE_TOUCH : IGNORE)) return;
      fromHandle = Boolean(target.closest(host.handle ? `${HANDLE}, ${host.handle}` : HANDLE));
      pointer = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startValue = host.value;
      mode = 'pending';
      tracker.reset();
      tracker.add(startValue);
      window.addEventListener('pointermove', move, { passive: false, signal });
      window.addEventListener('pointerup', end, { signal });
      window.addEventListener('pointercancel', end, { signal });
    },
    { signal },
  );

  // Safari turns a mouse drag over selected text into dragging that text, which cancels the pointer. While the sheet
  // is following a pointer, a native drag never starts.
  element.addEventListener(
    'dragstart',
    (event) => {
      if (pointer !== -1) event.preventDefault();
    },
    { signal },
  );

  // A click that ended a drag isn't a click.
  element.addEventListener(
    'click',
    (event) => {
      if (!host.suppressClick || !event.detail) return;
      host.suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal },
  );

  // Mouse wheel and trackpad: scrolling down raises the sheet a detent, scrolling up at the top of the content lowers
  // it. One step per gesture; a pause separates gestures, so a trackpad's coasting doesn't step it again.
  let lastWheel = 0;
  let used = false;
  element.addEventListener(
    'wheel',
    (event) => {
      if (!host.isOpen || mode !== 'none' || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      const fresh = event.timeStamp - lastWheel > 220;
      lastWheel = event.timeStamp;
      if (fresh) used = false;
      const scrolls = body.classList.contains('lg-sheet__body--scrolls');
      if (event.deltaY > 0 && scrolls && host.atTop) return;
      if (event.deltaY < 0 && body.scrollTop > 0) return;
      if (used) {
        if (!scrolls) event.preventDefault();
        return;
      }
      if (host.step(event.deltaY > 0 ? 1 : -1)) {
        used = true;
        event.preventDefault();
        event.stopPropagation();
      } else if (!scrolls) event.preventDefault();
    },
    { passive: false, signal },
  );

  // Touch browsers start scrolling scrollable content on the first touchmove and then cancel the pointer, so the
  // sheet never sees the drag. Decide here too, from the same rules, and keep the browser out of a sheet drag.
  let touchX = 0;
  let touchY = 0;
  element.addEventListener(
    'touchstart',
    (event) => {
      touchX = event.touches[0]?.clientX ?? 0;
      touchY = event.touches[0]?.clientY ?? 0;
    },
    { passive: true, signal },
  );
  element.addEventListener(
    'touchmove',
    (event) => {
      if (mode === 'sheet' || mode === 'peek' || mode === 'move') {
        if (event.cancelable) event.preventDefault();
        return;
      }
      if (mode !== 'pending' || !event.cancelable || event.touches.length > 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - touchX;
      const dy = touch.clientY - touchY;
      const main = host.axis === 'x' ? -dx * host.sideSign : -dy;
      const cross = host.axis === 'x' ? dy : dx;
      // Too small to tell which way it's going yet. A pull down with the content at its top can only become a sheet
      // drag, so that one is kept from the browser straight away (otherwise Safari starts its own bounce first and
      // the sheet takes over with a hitch). Anything else is left alone until it's clear, as pointermove does.
      if (Math.abs(main) < SLOP && Math.abs(cross) < SLOP) {
        if (host.axis === 'y' && main < 0 && Math.abs(dy) >= Math.abs(dx) && body.scrollTop <= 0 && host.canDrag) {
          event.preventDefault();
        }
        return;
      }
      if (carries(main, cross)) {
        event.preventDefault();
        return;
      }
      if (Math.abs(cross) > Math.abs(main)) {
        if (host.axis === 'y' && host.peekSwipe?.canStart()) event.preventDefault();
        return;
      }
      if (!host.canDrag) return;
      const scrolls = body.scrollHeight > body.clientHeight + 1;
      const inContent = body.contains(event.target as Node) && !fromHandle;
      // Content that would scroll keeps the touch; everything else is a sheet drag.
      if (inContent && host.atTop && scrolls && (main > 0 || body.scrollTop > 0)) return;
      event.preventDefault();
    },
    { passive: false, signal },
  );

  return () => {
    stop();
    listeners.abort();
  };
}
