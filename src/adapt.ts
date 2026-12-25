// Keeping what's on the glass readable. A page can't read its own pixels, so what lies behind the sheet is painted again,
// very small, from the backgrounds and pictures that are there. From how bright and how busy that is follow the theme
// (dark or light text), and how much tint the glass needs at least.

export interface Behind {
  /** Brightness of each spot, 0 to 1, as contrast is measured. */
  spots: number[];
}
export interface Verdict {
  scheme: 'light' | 'dark';
  /** The least tint that keeps it readable, 0 to 1. */
  tint: number;
}

const COLUMNS = 26;
/** Looking further than this costs more than it tells. */
const MOST = 700;
/** Contrast the text gets over all but the most difficult spots. A soft halo around it does the rest. */
const CONTRAST = 4.5;

let paper: CanvasRenderingContext2D | null = null;
const pictures = new Map<string, HTMLImageElement>();

const linear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const brightness = (r: number, g: number, b: number): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** The part of a picture that shows in a box, as `object-fit` or `background-size` cut it. */
export function cut(width: number, height: number, box: DOMRect, fit: string, position: string) {
  if (fit !== 'cover' && fit !== 'none') return { x: 0, y: 0, w: width, h: height };
  const scale = Math.max(box.width / width, box.height / height);
  const [w, h] = [box.width / scale, box.height / scale];
  const [px = 50, py = 50] = position.split(' ').map((part) => (part.endsWith('%') ? Number.parseFloat(part) : 50));
  return { x: ((width - w) * px) / 100, y: ((height - h) * py) / 100, w, h };
}

/** The children from back to front: what is positioned lies over what isn't, and `z-index` decides among those. */
export function inOrder(element: Element): Element[] {
  const layers = [...element.children].map((child) => {
    const { position, zIndex } = getComputedStyle(child);
    const z = Number.parseInt(zIndex, 10);
    return { child, at: Number.isNaN(z) ? (position === 'static' ? 0 : 0.5) : z < 0 ? z : z + 0.5 };
  });
  return layers.sort((a, b) => a.at - b.at).map(({ child }) => child);
}

/** A background picture by its address, once it's there. Asks again when it has loaded. */
export function picture(url: string, loaded: () => void): HTMLImageElement | null {
  let image = pictures.get(url);
  if (!image) {
    image = new Image();
    pictures.set(url, image);
    image.addEventListener('load', loaded, { once: true });
    image.src = url;
  }
  return image.complete && image.naturalWidth ? image : null;
}

/**
 * What is behind `area`, or null when it can't be told, such as with pictures from another site. `dim` is how dark the
 * backdrop is.
 */
export function lookBehind(area: DOMRect, skip: Element, dim: number, again: () => void): Behind | null {
  if (area.width < 1 || area.height < 1) return null;
  const rows = Math.max(1, Math.round((COLUMNS * area.height) / area.width));
  paper ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!paper) return null;
  const { canvas } = paper;
  canvas.width = COLUMNS;
  canvas.height = rows;
  const [sx, sy] = [COLUMNS / area.width, rows / area.height];
  const put = (box: DOMRect) =>
    [(box.left - area.left) * sx, (box.top - area.top) * sy, box.width * sx, box.height * sy] as const;
  paper.imageSmoothingQuality = 'medium';
  paper.fillStyle =
    getComputedStyle(document.documentElement).colorScheme.includes('dark') &&
    matchMedia('(prefers-color-scheme: dark)').matches
      ? '#121212'
      : '#fff';
  paper.fillRect(0, 0, COLUMNS, rows);

  let looked = 0;
  const paint = (element: Element): void => {
    if (element === skip || looked > MOST || element.classList.contains('lg-sheet-layer')) return;
    looked++;
    const style = getComputedStyle(element);
    const alpha = Number(style.opacity);
    if (style.display === 'none' || !alpha) return;
    const box = element.getBoundingClientRect();
    const near = box.right > area.left && box.left < area.right && box.bottom > area.top && box.top < area.bottom;
    if (near && style.visibility !== 'hidden') {
      const context = paper as CanvasRenderingContext2D;
      context.globalAlpha = alpha;
      const { backgroundColor, backgroundImage } = style;
      if (backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') {
        context.fillStyle = backgroundColor;
        context.fillRect(...put(box));
      }
      const url = backgroundImage.match(/url\("(.+?)"\)/)?.[1];
      const source =
        element instanceof HTMLImageElement
          ? element.complete && element.naturalWidth
            ? element
            : null
          : element instanceof HTMLVideoElement
            ? element.readyState > 1
              ? element
              : null
            : element instanceof HTMLCanvasElement
              ? element
              : url
                ? picture(url, again)
                : null;
      if (element instanceof HTMLImageElement && !source) element.addEventListener('load', again, { once: true });
      if (source) {
        const width =
          source instanceof HTMLImageElement
            ? source.naturalWidth
            : source instanceof HTMLVideoElement
              ? source.videoWidth
              : source.width;
        const height =
          source instanceof HTMLImageElement
            ? source.naturalHeight
            : source instanceof HTMLVideoElement
              ? source.videoHeight
              : source.height;
        const part =
          url && source !== element
            ? cut(width, height, box, style.backgroundSize, style.backgroundPosition)
            : cut(width, height, box, style.objectFit, style.objectPosition);
        if (width && height) context.drawImage(source, part.x, part.y, part.w, part.h, ...put(box));
      }
      context.globalAlpha = 1;
    }
    // A box that cuts off what's in it has nothing for us when it's elsewhere.
    if (near || style.overflow === 'visible') for (const child of inOrder(element)) paint(child);
  };
  paint(document.documentElement);
  if (dim > 0) {
    paper.fillStyle = `rgb(0 0 0 / ${dim})`;
    paper.fillRect(0, 0, COLUMNS, rows);
  }
  try {
    const { data } = paper.getImageData(0, 0, COLUMNS, rows);
    const spots: number[] = [];
    for (let i = 0; i < data.length; i += 4) spots.push(brightness(data[i], data[i + 1], data[i + 2]));
    return { spots: spots.sort((a, b) => a - b) };
  } catch {
    // A picture from another site: the browser doesn't let anyone read that. A fresh canvas can be read again.
    paper = null;
    return null;
  }
}

/** The brightness of a CSS colour. */
export function brightnessOf(color: string): number {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!probe) return 0;
  probe.canvas.width = probe.canvas.height = 1;
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return brightness(r, g, b);
}
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export interface Ink {
  text: number;
  surface: number;
}
/**
 * The theme that needs the least tint to be readable over `behind`, and that tint. `wanted` is the tint that was asked
 * for. The theme it has now wins when they're close, so it doesn't go back and forth.
 */
export function judge(
  behind: Behind,
  inks: Partial<Record<'light' | 'dark', Ink>>,
  wanted: number,
  now: 'light' | 'dark',
): Verdict {
  const { spots } = behind;
  // Light text has trouble with the brightest spots, dark text with the darkest. A few may stay difficult.
  const dark = spots[Math.floor(spots.length * 0.06)] ?? 0;
  const light = spots[Math.floor(spots.length * 0.94)] ?? 1;
  const needs = ({ text, surface }: Ink): number => {
    const hard = text > surface ? light : dark;
    for (let tint = wanted; tint < 1; tint += 0.03)
      if (contrast(text, hard + (surface - hard) * tint) >= CONTRAST) return tint;
    return 1;
  };
  let best: Verdict | null = null;
  for (const scheme of [now, now === 'light' ? 'dark' : 'light'] as const) {
    const ink = inks[scheme];
    if (!ink) continue;
    const tint = needs(ink);
    if (!best || tint < best.tint - 0.09) best = { scheme, tint };
  }
  return best ?? { scheme: now, tint: wanted };
}
