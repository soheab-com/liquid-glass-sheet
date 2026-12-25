// `<glass-sheet>`: the sheet as a custom element. Its children are the sheet's content. Simple options are attributes;
// set the `options` property for the rest. Toggle the `open` attribute (or call `show()` and `hide()`) to open and
// close it; it fires `open`, `close` and `detent` events.
//
//   <glass-sheet label="Filters" detents="medium large" wide-layout="panel">…</glass-sheet>

import { mountLiquidGlassSheet } from './index.js';
import type { LiquidGlassSheet, LiquidGlassSheetOptions, SheetDetent, SheetPlacement } from './types.js';

const ATTRIBUTES = [
  'open',
  'label',
  'detents',
  'stops',
  'initial',
  'modal',
  'modal-from',
  'dismissible',
  'grabber',
  'theme',
  'transparency',
  'blur',
  'radius',
  'refraction',
  'refraction-text',
  'step-back',
  'bar-title',
  'bar-close',
  'flick',
  'float',
  'placement',
  'size',
  'movable',
  'wide-layout',
  'wide-from',
  'wide-gestures',
] as const;

function parseDetent(value: string): SheetDetent {
  if (value === 'medium' || value === 'large' || value === 'fit') return value;
  if (value.endsWith('%')) return value as `${number}%`;
  return Number(value);
}

const flag = (value: string | null, fallback: boolean): boolean =>
  value === null ? fallback : value !== 'false' && value !== 'off';

export class GlassSheetElement extends HTMLElement {
  static observedAttributes = ATTRIBUTES;
  /** Options beyond the attributes; attributes win where both are set. */
  options: Partial<Omit<LiquidGlassSheetOptions, 'content' | 'open'>> = {};
  private sheet: LiquidGlassSheet | null = null;
  private readonly content = document.createElement('div');
  private syncing = false;

  /** The sheet instance while connected. */
  get instance(): LiquidGlassSheet | null {
    return this.sheet;
  }

  connectedCallback(): void {
    this.hidden = true;
    this.content.className = 'lg-sheet__element-root';
    this.content.append(...this.childNodes);
    // Children added later go into the sheet too.
    this.observer.observe(this, { childList: true });
    this.sheet = mountLiquidGlassSheet({
      ...this.read(),
      content: this.content,
      open: false,
      onOpen: (sheet) => {
        this.options.onOpen?.(sheet);
        this.reflect(true);
        this.dispatchEvent(new Event('open'));
      },
      onClose: (sheet) => {
        this.options.onClose?.(sheet);
        this.reflect(false);
        this.dispatchEvent(new Event('close'));
      },
      onDetent: (index, sheet) => {
        this.options.onDetent?.(index, sheet);
        this.dispatchEvent(new CustomEvent('detent', { detail: { index } }));
      },
    });
    if (this.hasAttribute('open')) void this.sheet.open();
  }

  disconnectedCallback(): void {
    this.observer.disconnect();
    this.sheet?.destroy();
    this.sheet = null;
    this.append(...this.content.childNodes);
  }

  attributeChangedCallback(name: string): void {
    if (!this.sheet || this.syncing) return;
    if (name === 'open') {
      if (this.hasAttribute('open')) void this.sheet.open();
      else void this.sheet.close();
      return;
    }
    this.sheet.setOptions(this.read());
  }

  show(): Promise<void> {
    return this.sheet?.open() ?? Promise.resolve();
  }

  hide(): Promise<void> {
    return this.sheet?.close() ?? Promise.resolve();
  }

  private readonly observer = new MutationObserver(() => {
    if (!this.childNodes.length) return;
    this.content.append(...this.childNodes);
    this.sheet?.update();
  });

  private reflect(open: boolean): void {
    this.syncing = true;
    this.toggleAttribute('open', open);
    this.syncing = false;
  }

  private read(): Omit<LiquidGlassSheetOptions, 'content'> {
    const get = (name: string) => this.getAttribute(name);
    const number = (name: string) => (get(name) === null ? undefined : Number(get(name)));
    const options: Omit<LiquidGlassSheetOptions, 'content'> = {
      ...this.options,
      label: get('label') ?? this.options.label ?? '',
    };
    const detents = get('detents');
    if (detents) options.detents = detents.trim().split(/\s+/).map(parseDetent);
    const stops = get('stops');
    if (stops === 'anywhere' || stops === 'detents') options.stops = stops;
    if (number('initial') !== undefined) options.initial = number('initial')!;
    if (get('modal') !== null) options.modal = flag(get('modal'), true);
    if (number('modal-from') !== undefined) options.modalFrom = number('modal-from')!;
    if (get('dismissible') !== null) options.dismissible = flag(get('dismissible'), true);
    if (get('grabber') !== null) options.grabber = flag(get('grabber'), true);
    if (get('step-back') !== null)
      options.stepBack = get('step-back') === 'open' ? { start: 'open' } : flag(get('step-back'), true);
    const glass = { ...this.options.glass };
    const theme = get('theme');
    if (theme === 'light' || theme === 'dark' || theme === 'auto') glass.theme = theme;
    if (number('transparency') !== undefined) glass.transparency = number('transparency')!;
    if (number('blur') !== undefined) glass.blur = number('blur')!;
    if (get('radius')) glass.radius = get('radius')!;
    if (get('refraction') !== null) {
      const asked = get('refraction');
      glass.refraction = asked === 'rim' || asked === 'frosted' || asked === 'lens' ? asked : flag(asked, true);
    }
    if (get('refraction-text') !== null) glass.refractionText = flag(get('refraction-text'), true);
    options.glass = glass;
    if (get('bar-title') !== null || get('bar-close') !== null) {
      options.bar = { ...this.options.bar };
      if (get('bar-title') !== null) options.bar.title = get('bar-title')!;
      if (get('bar-close') !== null) options.bar.close = get('bar-close') || true;
    }
    const flick = get('flick');
    if (flick === 'ends' || flick === 'next' || flick === 'none') options.flick = flick;
    if (get('float') !== null) options.float = flag(get('float'), true);
    const placement = get('placement');
    if (placement === 'bottom' || placement === 'left' || placement === 'right' || placement === 'center')
      options.placement = placement;
    if (get('size')) options.size = get('size')!;
    // On its own it's on; a list names the places.
    const movable = get('movable');
    if (movable !== null) {
      const places = movable
        .split(/\s+/)
        .filter((place): place is SheetPlacement => /^(bottom|left|right|center)$/.test(place));
      options.movable = places.length ? places : flag(movable, true);
    }
    const wide = { ...this.options.wide };
    const layout = get('wide-layout');
    if (layout === 'card' || layout === 'panel') wide.layout = layout;
    if (get('wide-from') === 'off') wide.from = false;
    else if (number('wide-from') !== undefined) wide.from = number('wide-from')!;
    if (get('wide-gestures') !== null) wide.gestures = flag(get('wide-gestures'), true);
    options.wide = wide;
    return options;
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('glass-sheet')) {
  customElements.define('glass-sheet', GlassSheetElement);
}

declare global {
  interface HTMLElementTagNameMap {
    'glass-sheet': GlassSheetElement;
  }
}
