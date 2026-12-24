// Turns the builder's settings into sheet options. The same object feeds the preview and the copied code, so what
// you copy is exactly what you see.

import type { LiquidGlassSheetOptions, SheetDetent } from '@soheab-com/liquid-glass-sheet';
import type { Config } from './config.js';

export type PlainOptions = Omit<LiquidGlassSheetOptions, 'content' | 'peeks' | 'bar'> & {
  bar?: { title: string; close: boolean };
};

export function detentsOf(config: Config): SheetDetent[] {
  const list: SheetDetent[] = [];
  if (config.custom > 0) list.push(config.custom);
  if (config.medium) list.push('medium');
  if (config.fit) list.push('fit');
  if (config.large) list.push('large');
  return list.length ? list : ['medium'];
}

/** Options that differ from the package defaults, in the order a person would write them. */
export function optionsOf(config: Config): PlainOptions {
  const options: PlainOptions = { label: config.bar ? config.barTitle || 'Details' : 'Details' };
  if (config.placement !== 'bottom') {
    options.placement = config.placement;
    if (config.size > 0) options.size = `${config.size}px`;
  }
  if (config.movable) options.movable = true;
  const detents = detentsOf(config);
  if (detents.join() !== 'medium,large') options.detents = detents;
  if (config.stops === 'detents') options.stops = 'detents';
  if (config.flick !== 'ends') options.flick = config.flick;
  if (config.float && config.placement === 'bottom' && !config.peeks) options.float = true;
  const initial = Math.min(config.initial, detents.length - 1);
  if (initial > 0) options.initial = initial;
  if (!config.dismissible) options.dismissible = false;
  if (!config.modal) {
    options.modal = false;
    if (config.modalFrom > 0 && config.modalFrom < detents.length) options.modalFrom = config.modalFrom;
  }
  if (config.dim !== 30) options.backdrop = { dim: config.dim / 100 };
  if (config.modal && !config.stepBack) options.stepBack = false;
  else if (config.modal && (config.stepScale !== 6.5 || config.stepStart !== 'top' || config.stepTilt))
    options.stepBack = {
      ...(config.stepStart !== 'top' && { start: config.stepStart }),
      ...(config.stepScale !== 6.5 && { scale: config.stepScale / 100 }),
      ...(config.stepTilt > 0 && { tilt: config.stepTilt }),
    };
  if (!config.grabber) options.grabber = false;

  const glass: NonNullable<LiquidGlassSheetOptions['glass']> = {};
  if (config.theme !== 'auto') glass.theme = config.theme;
  if (config.tint) glass.background = config.tint;
  if (config.transparency !== 14) glass.transparency = config.transparency;
  if (config.blur !== 20) glass.blur = config.blur;
  if (config.radius !== 28) glass.radius = `${config.radius}px`;
  if (!config.rim) glass.rim = false;
  if (config.refraction) glass.refraction = true;
  if (!config.adapt) glass.adapt = false;
  if (config.accent) glass.colors = { accent: config.accent };
  if (Object.keys(glass).length) options.glass = glass;

  if (config.bar) options.bar = { title: config.barTitle, close: config.barClose };

  const wide: NonNullable<LiquidGlassSheetOptions['wide']> = {};
  if (config.wideLayout !== 'card') wide.layout = config.wideLayout;
  if (config.wideFrom !== 700) wide.from = config.wideFrom;
  if (config.wideGestures) wide.gestures = true;
  if (Object.keys(wide).length) options.wide = wide;

  if (config.response !== 0.34 || config.damping !== 1) {
    const spring = { response: config.response, dampingRatio: config.damping };
    options.springs = { open: spring, detent: spring };
  }
  if (config.rubberBand !== 0.55) options.rubberBand = config.rubberBand;
  return options;
}
