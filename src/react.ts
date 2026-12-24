// React binding: the `<LiquidGlassSheet>` component and the `useLiquidGlassSheet` hook. React and react-dom are peer
// dependencies; the core doesn't need them.
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { mountLiquidGlassSheet } from './index.js';
import type { LiquidGlassSheetOptions, LiquidGlassSheet as Sheet } from './types.js';

export type LiquidGlassSheetProps = Omit<LiquidGlassSheetOptions, 'content' | 'open' | 'container'> & {
  /** Whether the sheet is open. Closing it by a swipe, Escape or the backdrop calls `onClose`. */
  open: boolean;
  children?: ReactNode;
  /** Gets the sheet instance, for `setDetent`, `expand` and `setOptions`. */
  sheetRef?: RefObject<Sheet | null>;
};

const CALLBACKS = ['onOpen', 'onClose', 'onDetent', 'onPaint'] as const;

/**
 * Renders its children into a sheet. Options are read when the sheet mounts; callbacks always call the latest
 * render's version. To change other options later, call `setOptions` on the instance from `sheetRef`.
 */
export function LiquidGlassSheet(props: LiquidGlassSheetProps): ReactNode {
  const { open, children, sheetRef, ...options } = props;
  const { host, sheet } = useLiquidGlassSheet(options);
  useImperativeHandle(sheetRef, () => sheet as Sheet, [sheet]);

  useEffect(() => {
    if (!sheet) return;
    if (open) void sheet.open();
    else void sheet.close();
  }, [open, sheet]);

  // The content's size can change with every render; the sheet keeps the same element and measures it again.
  useLayoutEffect(() => {
    if (sheet?.isOpen) sheet.update();
  });

  return host ? createPortal(children, host) : null;
}

/**
 * Creates a closed sheet whose content is `host`: render into it with a portal, then call `sheet.open()`. The sheet
 * is destroyed on unmount. Both are null until the component has mounted (and during server rendering).
 */
export function useLiquidGlassSheet(options: Omit<LiquidGlassSheetOptions, 'content' | 'open'>): {
  host: HTMLElement | null;
  sheet: Sheet | null;
} {
  const latest = useRef(options);
  latest.current = options;
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);

  useEffect(() => {
    const element = document.createElement('div');
    element.className = 'lg-sheet__react-root';
    const callbacks: Partial<LiquidGlassSheetOptions> = {};
    for (const name of CALLBACKS) {
      // biome-ignore lint/suspicious/noExplicitAny: each callback is passed straight through with its own arguments.
      (callbacks as any)[name] = (...args: unknown[]) => (latest.current[name] as any)?.(...args);
    }
    const created = mountLiquidGlassSheet({ ...latest.current, ...callbacks, content: element, open: false });
    setHost(element);
    setSheet(created);
    return () => {
      created.destroy();
      setHost(null);
      setSheet(null);
    };
  }, []);

  return { host, sheet };
}
