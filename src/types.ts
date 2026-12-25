import type { SpringOptions } from './spring.js';

/**
 * A height the sheet can rest at. `medium` is about half the screen, `large` the full sheet and `fit` the height of
 * its content. A number is pixels, a percentage is of the viewport height, and a function gets the viewport height
 * and returns pixels.
 */
export type SheetDetent = 'medium' | 'large' | 'fit' | number | `${number}%` | ((viewport: number) => number);

/** Where a sheet sits: along the bottom, along a side, or in the middle. */
export type SheetPlacement = 'bottom' | 'left' | 'right' | 'center';

/** Spring settings for each kind of movement. */
export interface SheetSprings {
  /** Opening. Default: response 0.34, damping 1. */
  open?: Pick<SpringOptions, 'response' | 'dampingRatio'>;
  /** Moving between detents after a drag or a call. Default: response 0.34, damping 1. */
  detent?: Pick<SpringOptions, 'response' | 'dampingRatio'>;
  /** Closing. Default: response 0.3, damping 1. */
  close?: Pick<SpringOptions, 'response' | 'dampingRatio'>;
  /** Moving to another side while open. Default: response 0.42, damping 0.86. */
  move?: Pick<SpringOptions, 'response' | 'dampingRatio'>;
}

export interface SheetBackdropOptions {
  /** How dark the backdrop gets, 0 to 1. Default 0.3. */
  dim?: number;
  /** Backdrop colour. Default black. */
  color?: string;
  /** Close the sheet when the backdrop is tapped. Default: the sheet's `dismissible`. */
  closeOnTap?: boolean;
}

/** The page behind steps back while the sheet comes forward. */
export interface SheetStepBackOptions {
  /** What steps back. Default: `[data-sheet-page]`, or the body's other children when nothing is marked. */
  targets?: string | (() => Iterable<HTMLElement>);
  /**
   * When it begins. `top`: on the last stretch to the tallest detent, for a sheet along the bottom. `open`: from the
   * first movement, all the way, also for a sheet along a side or in the middle. Default `top`.
   */
  start?: 'top' | 'open';
  /** Lean back in depth as well, in degrees. Around 6 looks natural. Default 0. */
  tilt?: number;
  /** How much it shrinks, 0 to 1. Default 0.065. */
  scale?: number;
  /** How far it moves down, in pixels. Default 12. */
  offset?: number;
  /** Corner radius it gets, in pixels. Default 12. */
  radius?: number;
  /** How much it darkens on top of the backdrop, 0 to 1. Default 0. */
  dim?: number;
}

export interface SheetGlassOptions {
  /** Light, dark, or following the page's `color-scheme`. Default `auto`. */
  theme?: 'light' | 'dark' | 'auto';
  /** Any CSS background for the glass tint. Default: the theme's surface colour. */
  background?: string;
  /** 0 is solid, 100 fully clear. Default 14. */
  transparency?: number;
  /** Frost blur in pixels at full tint. Default 20. */
  blur?: number;
  /**
   * Keep what's on it readable as it gets clearer. With the theme on `auto` the text turns dark or light by what's
   * behind the sheet, and over a busy picture the glass keeps as much tint as it needs. It can't look at pictures
   * from other sites. Default true.
   */
  adapt?: boolean;
  /** Draw the lit rim along the edge. Default true. */
  rim?: boolean;
  /**
   * Bend what's behind the sheet's edge like a lens. Chromium bends the live backdrop; Safari and Firefox bend a copy
   * of the elements marked `data-sheet-refract`. `'rim'` bends only at the edge, in every browser and without marking
   * anything, and leaves the rest frosted: light enough for a phone. `'frosted'` makes that edge as blurry as the rest,
   * and `'lens'` lets the bend go on through the whole sheet. Default false.
   */
  refraction?: boolean | 'rim' | 'frosted' | 'lens';
  /** With `refraction: 'rim'`, bend the page's text along with its pictures and colours. Default false. */
  refractionText?: boolean;
  /** Top corner radius, any CSS length. Default 28px. */
  radius?: string;
  /** Extra colours: `accent`, `text`, `rim`, `highlight`, `shadow`, `grabber`. */
  colors?: Partial<Record<'accent' | 'text' | 'rim' | 'highlight' | 'shadow' | 'grabber', string>>;
}

/** A sheet that floats while it's low, and grows to the edges on its way up. */
export interface SheetFloatOptions {
  /** Space around it while it floats, in pixels. Default 10. */
  gap?: number;
  /** Radius of all four corners while it floats, in pixels. Default: a little more than `glass.radius`. */
  radius?: number;
}

export interface SheetGrabberOptions {
  /** Tapping it moves between the smallest and tallest detent. Default true when there is more than one detent. */
  cycles?: boolean;
  /** Accessible names for the two states. */
  expandLabel?: string;
  collapseLabel?: string;
  /** Accessible name when tapping it moves the sheet to another place. Default `Move to the left`, and so on. */
  moveLabel?: (to: SheetPlacement) => string;
}

/** A bar at the top that stays put while the content scrolls, and works as a drag handle. */
export interface SheetBarOptions {
  title?: string;
  /** Buttons or other elements at the start. */
  leading?: readonly Element[];
  /** Buttons or other elements at the end. */
  trailing?: readonly Element[];
  /** Add a close button at the end. A string sets its accessible name. Default false. */
  close?: boolean | string;
}

export type SheetItemId = string | number;

/** Where the items beside the shown one come from. */
export interface SheetPeekSource {
  /** The item beside the shown one (1 next, -1 previous), or undefined at an end. */
  neighbour(side: 1 | -1): SheetItemId | undefined;
  /** What a peek shows of an item: usually its icon and name. */
  head(id: SheetItemId): Element;
  /** Show that item in the sheet. Update the content, then call `sheet.update()`. */
  go(id: SheetItemId, side: 1 | -1): void;
  current(): SheetItemId;
}

/** The previous and next item peek out beside the sheet; swiping sideways or tapping a peek moves to it. */
export interface SheetPeekOptions {
  source: SheetPeekSource;
  /** Gap between the sheet and a peek, in pixels. Default 8. */
  gap?: number;
  /** Swipe between items. Default true. */
  swipe?: boolean;
  /** A full preview of an item, drawn beside the sheet while swiping. Default: its peek. */
  preview?: (id: SheetItemId) => Element;
  /**
   * The first few times, the sheet slides a little to the side and back to show it can. `true` is 3 times; a number
   * sets how many. Counted in localStorage under `lg-sheet:nudges:<key>`. Default false.
   */
  nudge?: boolean | { times?: number; key?: string };
}

/** Layout above a viewport width. */
export interface SheetWideOptions {
  /** Width in CSS pixels from which the wide layout applies. Default 700. `false` keeps the bottom sheet everywhere. */
  from?: number | false;
  /** A centred card or a panel along one side. Default `card`. */
  layout?: 'card' | 'panel';
  /** Side for the panel. Default `right` (`left` in right-to-left pages). */
  side?: 'left' | 'right';
  /** Width of the card or panel, any CSS length. Default 540px for the card, 400px for the panel. */
  width?: string;
  /**
   * Keep detents, dragging, the rubber band and the page stepping back in the wide layout. The panel then drags
   * sideways. Default false: it fades or slides in and has one size.
   */
  gestures?: boolean;
}

export interface SheetPaintState {
  /** Visible height in pixels. */
  height: number;
  /** How far the sheet sits below its full height, in pixels. */
  offset: number;
  /** 0 closed, 1 at the smallest detent, 2 at the tallest; in between while moving. */
  progress: number;
  /** How far the page behind has stepped back, 0…1. Use it to fade your own things, like a tab bar. */
  lift: number;
  element: HTMLElement;
}

export interface LiquidGlassSheetOptions {
  /** Accessible name of the sheet. */
  label: string;
  /**
   * What the sheet shows. A function is called again on `update()`; when it returns the element already shown,
   * that element stays (with its focus, typed text and scroll) and the sheet only measures it again.
   */
  content: Element | string | ((sheet: LiquidGlassSheet) => Element);
  /**
   * Where it sits, on every screen size: `bottom`, `left`, `right` or `center`. A sheet along a side slides in from
   * there. Default `bottom`, which follows `wide` on larger screens.
   */
  placement?: SheetPlacement;
  /** Width along a side or in the middle, any CSS length. Default 400px and 540px, and never wider than the screen. */
  size?: string;
  /**
   * Let people drag the open sheet to another place. `true` is left and right for a sheet along a side, and all four
   * otherwise; a list names the places. The grabber moves it too, with a tap or the arrow keys. Default false.
   */
  movable?: boolean | readonly SheetPlacement[];
  /** Heights it can rest at, smallest first. Default `['medium', 'large']`. */
  detents?: readonly SheetDetent[];
  /**
   * Where it can come to rest after a drag. `anywhere`: wherever it's let go (a flick carries on first), between the
   * lowest and highest detent, settling on a detent when close to one. `detents`: only at the detents. Default
   * `anywhere`.
   */
  stops?: 'anywhere' | 'detents';
  /**
   * What a quick flick does. `ends`: all the way, up to the tallest detent and down to closed (or the lowest one when
   * it can't be closed). `next`: one detent at a time. `none`: it only carries on a little. Default `ends`.
   */
  flick?: 'ends' | 'next' | 'none';
  /**
   * Float free of the edges while it's low, with all four corners round. On its way to the tallest detent it grows to
   * the edges and its corners change along, and back again on its way down. For a sheet along the bottom, without
   * `peeks`. Default false.
   */
  float?: boolean | SheetFloatOptions;
  /** Index of the detent it opens at. Default 0. */
  initial?: number;
  /** Swiping down, Escape and a backdrop tap close it. Default true. */
  dismissible?: boolean;
  /**
   * A modal sheet dims and blocks the page and keeps focus inside. A non-modal one leaves the page usable, like the
   * sheet in a maps app. Default true.
   */
  modal?: boolean;
  /** For a non-modal sheet: the detent index from which it becomes modal. */
  modalFrom?: number;
  backdrop?: SheetBackdropOptions;
  /**
   * The page behind steps back. Default on at the tallest detent, but off for a sheet that isn't modal unless you set
   * it. `false` turns it off.
   */
  stepBack?: boolean | SheetStepBackOptions;
  /** Default true. */
  grabber?: boolean | SheetGrabberOptions;
  glass?: SheetGlassOptions;
  bar?: SheetBarOptions;
  peeks?: SheetPeekOptions;
  wide?: SheetWideOptions;
  springs?: SheetSprings;
  /** How far it gives when pulled past an end, 0 to 1. Default 0.55 (UIKit's). 0 stops it dead. */
  rubberBand?: number;
  /** Lift the sheet above the on-screen keyboard. Default true. */
  keyboard?: boolean;
  /** Stop the page behind from scrolling while a modal sheet is open. Default true. */
  lockScroll?: boolean;
  /** Where the sheet's layer goes. Default `document.body`. */
  container?: HTMLElement;
  /** A selector for more parts of the content the sheet can be dragged by, like your own header. */
  handle?: string;
  /** Extra class names on the sheet. */
  className?: string;
  /**
   * Open as soon as it's mounted. `instant` skips the motion, for a sheet that was already open, such as before a
   * reload. Default true.
   */
  open?: boolean | 'instant';
  onOpen?: (sheet: LiquidGlassSheet) => void;
  onClose?: (sheet: LiquidGlassSheet) => void;
  onDetent?: (index: number, sheet: LiquidGlassSheet) => void;
  /** It moved to another place, by dragging or by `moveTo()`. */
  onPlacement?: (placement: SheetPlacement, sheet: LiquidGlassSheet) => void;
  /** Called on every frame the sheet moves. */
  onPaint?: (state: SheetPaintState) => void;
}

export interface LiquidGlassSheet {
  /** The sheet element (`role="dialog"`). */
  readonly element: HTMLElement;
  /** Index of the detent it rests at or is moving to. */
  readonly detent: number;
  readonly isOpen: boolean;
  /** Where it sits now, also when `wide` or a drag put it there. */
  readonly placement: SheetPlacement;
  /** Whether the wide layout is showing. */
  readonly wide: boolean;
  /** Opens it at `detent` (default: `initial`). Resolves when it has settled. */
  open(detent?: number): Promise<void>;
  /** Resolves when it has gone. */
  close(): Promise<void>;
  /** Calls the content function again and measures. */
  update(): void;
  setDetent(index: number): Promise<void>;
  /** Moves to the tallest detent. */
  expand(): Promise<void>;
  /** Moves it to another place, also while it's open. Resolves when it has settled. */
  moveTo(placement: SheetPlacement): Promise<void>;
  /** Changes options while mounted. */
  setOptions(options: Partial<Omit<LiquidGlassSheetOptions, 'container'>>): void;
  /** Removes the sheet at once, with no motion, and puts the page back. */
  destroy(): void;
}
