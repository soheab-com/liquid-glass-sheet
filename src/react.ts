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

const CALLBACKS = ['onOpen', 'onClose', 'onDetent', 'onPlacement', 'onPaint'] as const;
type HookOptions = Omit<LiquidGlassSheetOptions, 'content' | 'open'>;

function sameOption(previous: unknown, next: unknown): boolean {
  if (Object.is(previous, next)) return true;
  if (Array.isArray(previous) && Array.isArray(next))
    return previous.length === next.length && previous.every((item, index) => sameOption(item, next[index]));
  if (!isPlainObject(previous) || !isPlainObject(next)) return false;
  const keys = Object.keys(previous);
  return (
    keys.length === Object.keys(next).length &&
    keys.every((key) => Object.hasOwn(next, key) && sameOption(previous[key], next[key]))
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Renders its children into a sheet. Changed options are applied to the existing sheet, and callbacks use the latest render.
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

  return host ? createPortal(children, host) : null;
}

/**
 * Creates a closed sheet whose content is `host`: render into it with a portal, then call `sheet.open()`. The sheet
 * is destroyed on unmount. Both are null until the component has mounted (and during server rendering).
 */
export function useLiquidGlassSheet(options: HookOptions): {
  host: HTMLElement | null;
  sheet: Sheet | null;
} {
  const latest = useRef(options);
  latest.current = options;
  const applied = useRef<HookOptions | null>(null);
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
    applied.current = latest.current;
    const created = mountLiquidGlassSheet({ ...applied.current, ...callbacks, content: element, open: false });
    setHost(element);
    setSheet(created);
    return () => {
      applied.current = null;
      created.destroy();
      setHost(null);
      setSheet(null);
    };
  }, []);

  useLayoutEffect(() => {
    const previous = applied.current;
    if (!sheet || !previous) return;
    const keys = new Set([...Object.keys(previous), ...Object.keys(options)] as (keyof HookOptions)[]);
    const changes = [...keys]
      .filter((key) => key !== 'container' && !CALLBACKS.some((name) => name === key))
      .filter((key) => !sameOption(previous[key], options[key]));
    if (changes.length) sheet.setOptions(Object.fromEntries(changes.map((key) => [key, options[key]])));
    applied.current = options;
  });

  return { host, sheet };
}
