// Above a viewport width the sheet becomes a centred card or a side panel.

import type { SheetWideOptions } from './types.js';

export type WideLayout = 'bottom' | 'card' | 'panel';

export const DEFAULT_WIDE_FROM = 700;

/** Whether the wide layout applies at this width (the window's, or the sheet's container's). */
export function isWide(options: SheetWideOptions | undefined, width: number): boolean {
  const from = options?.from ?? DEFAULT_WIDE_FROM;
  return from !== false && width >= from;
}
