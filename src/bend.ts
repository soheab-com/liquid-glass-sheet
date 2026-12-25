// The edge of the sheet as a lens. No browser but Chromium bends the live page, and bending a whole sheet on every frame
// of a drag is too much for a phone. So the page behind, which stands still while a sheet is open, is painted once on a
// canvas, and only a strip along the edge shows a bent piece of that. The rest stays the browser's own frosted glass.

import { cut, inOrder, picture } from './adapt.js';
import { pageMove } from './layer.js';
import { drawPixels, fillBend, rimPixels, rimShape, svgElement } from './refraction.js';

/** How far down the sides of a bottom sheet it goes, fading out on the way. */
const STRIP = 132;
/** More elements than this take longer to paint than it is worth. */
const MOST = 1600;
/** A page that keeps changing is painted at most this often, in ms. */
const PAUSE = 300;
/** How long it may paint per frame, in ms, and as a share of a frame that takes long anyway. */
const BUDGET = 4;
const SHARE = 0.3;
let sequence = 0;

/** @internal How much of the bent strip shows at each pixel (only alpha counts): all at the edge, none further in. */
export function edgePixels(width: number, height: number, corner: number, fade: boolean): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  const whole = fade ? height * 2 : height;
  const radius = Math.max(4, Math.min(corner, width / 2, whole / 2));
  const { rim } = rimShape(radius, 'edge');
  const smooth = (at: number) => {
    const t = Math.min(1, Math.max(0, at));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < height; y++) {
    const ny = Math.max(0, Math.abs(y + 0.5 - whole / 2) - (whole / 2 - radius));
    const down = fade ? smooth((height - y - 0.5) / (height * 0.6)) : 1;
    for (let x = 0; x < width; x++) {
      const nx = Math.max(0, Math.abs(x + 0.5 - width / 2) - (width / 2 - radius));
      const inward = (radius - Math.hypot(nx, ny)) / rim;
      data[(y * width + x) * 4 + 3] = Math.round(255 * down * smooth((0.85 - inward) / 0.55));
    }
  }
  return data;
}

/**
 * Paints what is on the screen, without open sheets: backgrounds and pictures, each where it is. Text only with `words`:
 * letters upside down in the edge can look like a mistake. Yields as it goes, so it can be spread over frames.
 */
function* paintBehind(
  canvas: HTMLCanvasElement,
  above: HTMLElement,
  words: boolean,
  again: () => void,
): Generator<void, boolean> {
  const context = canvas.getContext('2d');
  if (!context) return false;
  const pen = context;
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * sharp);
  canvas.height = Math.round(innerHeight * sharp);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  pen.scale(sharp, sharp);
  const root = getComputedStyle(document.documentElement);
  pen.fillStyle =
    root.colorScheme.includes('dark') &&
    (!root.colorScheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches)
      ? '#121212'
      : '#fff';
  pen.fillRect(0, 0, innerWidth, innerHeight);

  let looked = 0;
  const shape = (box: DOMRect, style: CSSStyleDeclaration) => {
    const given = Number.parseFloat(style.borderTopLeftRadius) || 0;
    const radius = style.borderTopLeftRadius.includes('%') ? (Math.min(box.width, box.height) * given) / 100 : given;
    pen.beginPath();
    pen.roundRect(box.left, box.top, box.width, box.height, Math.min(radius, box.width / 2, box.height / 2));
  };
  const range = document.createRange();
  /** Text where the browser put it: a line at once if there is only one, or else word by word. */
  function* write(node: Text, style: CSSStyleDeclaration, alpha: number): Generator<void, void> {
    const letters = node.data;
    if (!letters.trim()) return;
    const { scale } = pageMove();
    const put = (from: number, to: number) => {
      range.setStart(node, from);
      range.setEnd(node, to);
      const box = range.getBoundingClientRect();
      if (!box.width || box.right < 0 || box.left > innerWidth || box.bottom < 0 || box.top > innerHeight) return;
      let text = letters.slice(from, to).replace(/\s+/g, ' ');
      if (style.textTransform === 'uppercase') text = text.toUpperCase();
      else if (style.textTransform === 'lowercase') text = text.toLowerCase();
      pen.save();
      pen.globalAlpha = alpha;
      pen.fillStyle = style.color;
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      if ('letterSpacing' in pen && style.letterSpacing !== 'normal') pen.letterSpacing = style.letterSpacing;
      pen.direction = style.direction === 'rtl' ? 'rtl' : 'ltr';
      pen.textAlign = 'left';
      // The page may have stepped back, and its letters with it.
      pen.translate(box.left, box.top);
      pen.scale(scale, scale);
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(text);
      pen.fillText(text, 0, (box.height / scale - up - down) / 2 + up);
      pen.restore();
    };
    const start = letters.search(/\S/);
    const end = letters.trimEnd().length;
    range.setStart(node, start);
    range.setEnd(node, end);
    if (range.getClientRects().length < 2) {
      put(start, end);
      return;
    }
    let count = 0;
    for (const word of letters.matchAll(/\S+/g)) {
      put(word.index, word.index + word[0].length);
      if (++count > MOST) return;
      if (count % 20 === 0) yield;
    }
  }
  function* paint(element: Element, alpha: number): Generator<void, void> {
    if (++looked > MOST || element === above || element.classList.contains('lg-sheet-layer')) return;
    const style = getComputedStyle(element);
    const own = alpha * Number(style.opacity);
    if (style.display === 'none' || !own) return;
    const box = element.getBoundingClientRect();
    const near = box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight;
    const clips = style.overflow !== 'visible';
    if (!near && clips) return;
    if (near && style.visibility !== 'hidden') {
      pen.globalAlpha = own;
      const { backgroundColor, backgroundImage } = style;
      if (backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') {
        pen.fillStyle = backgroundColor;
        shape(box, style);
        pen.fill();
      }
      const url = backgroundImage.match(/url\("(.+?)"\)/)?.[1];
      const draw = (source: CanvasImageSource, width: number, height: number, fit: string, position: string) => {
        if (!width || !height) return;
        const part = cut(width, height, box, fit, position);
        pen.save();
        shape(box, style);
        pen.clip();
        pen.drawImage(source, part.x, part.y, part.w, part.h, box.left, box.top, box.width, box.height);
        pen.restore();
      };
      const back = url ? picture(url, again) : null;
      if (back) draw(back, back.naturalWidth, back.naturalHeight, style.backgroundSize, style.backgroundPosition);
      if (element instanceof HTMLImageElement) {
        if (element.complete)
          draw(element, element.naturalWidth, element.naturalHeight, style.objectFit, style.objectPosition);
      } else if (element instanceof HTMLVideoElement) {
        if (element.readyState > 1)
          draw(element, element.videoWidth, element.videoHeight, style.objectFit, style.objectPosition);
      } else if (element instanceof HTMLCanvasElement)
        draw(element, element.width, element.height, style.objectFit, style.objectPosition);
    }
    if (element instanceof SVGElement) return;
    if (clips) {
      pen.save();
      shape(box, style);
      pen.clip();
    }
    yield;
    if (words && near && style.visibility !== 'hidden')
      for (const node of element.childNodes) if (node instanceof Text) yield* write(node, style, own);
    for (const child of inOrder(element)) yield* paint(child, own);
    if (clips) pen.restore();
  }
  try {
    yield* paint(document.documentElement, 1);
  } catch {
    // Something that can't be drawn, such as a broken picture. Without it the glass is only frosted.
    return false;
  }
  return true;
}

/**
 * The canvas as a picture. Safari may give a canvas a layer of its own, and a filter around it does nothing then. When
 * the page allows no such pictures, or one from another site is in it, it stays a canvas.
 */
async function still(canvas: HTMLCanvasElement): Promise<HTMLElement> {
  let url = '';
  try {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
    if (!blob) return canvas;
    url = URL.createObjectURL(blob);
    const image = new Image();
    image.alt = '';
    image.src = url;
    image.style.width = canvas.style.width;
    image.style.height = canvas.style.height;
    await image.decode();
    return image;
  } catch {
    if (url) URL.revokeObjectURL(url);
    return canvas;
  }
}
const release = (surface: HTMLElement) => {
  if (surface instanceof HTMLImageElement) URL.revokeObjectURL(surface.src);
};

export interface Bend {
  /** Out of sight until the next `refresh()` is done. */
  hide(): void;
  /** The page may have changed. */
  refresh(): void;
  /** The sheet moved. `dim` is how dark the backdrop is now, `color` what colour. */
  place(dim: number, color: string): void;
  destroy(): void;
}

/** `whole` is for a sheet that shows all its edges. One along the bottom only shows its top. `words` bends text too. */
export function mountBend(sheet: HTMLElement, whole: () => boolean, words: () => boolean): Bend {
  const span = (name: string) => Object.assign(document.createElement('span'), { className: name });
  const box = span('lg-sheet__bend');
  box.setAttribute('aria-hidden', 'true');
  const lens = span('lg-sheet__refraction-lens');
  const frame = span('lg-sheet__refraction-frame');
  let surface: HTMLElement = document.createElement('canvas');
  const shade = span('lg-sheet__bend-shade');
  frame.append(surface, shade);
  lens.append(frame);
  box.append(lens, span('lg-sheet__bend-tint'));
  const assets = svgElement('svg', { 'aria-hidden': 'true', class: 'lg-sheet__refraction-assets' });
  box.append(assets);
  // Not to be seen before it is bent and in its place.
  box.style.visibility = 'hidden';
  box.style.opacity = '0';
  sheet.prepend(box);

  const id = `lg-sheet-bend-${++sequence}`;
  let size = '';
  let version = 0;
  let ready = false;
  let drawn = false;
  let flipped = false;
  let gone = false;
  let paintedAt = -Infinity;
  let hidden = false;
  /** The page changed while it was being painted. */
  let stale = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frameId = 0;
  let last = { dim: 0, color: '#000' };
  let placed = '';
  /** How far the page had stepped back when it was painted. */
  let then = pageMove();

  async function shape(): Promise<void> {
    const all = whole();
    const width = sheet.offsetWidth;
    const height = all ? sheet.offsetHeight : Math.min(sheet.offsetHeight, STRIP);
    if (width < 8 || height < 8) return;
    const radius = Math.round(Number.parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0);
    const next = `${width} ${height} ${radius} ${all}`;
    if (next === size) return;
    size = next;
    const corner = Math.max(4, radius);
    // The strip is the upper half of a shape twice as high, so it has corners at the top only.
    const map = drawPixels(
      width,
      height,
      rimPixels(width, all ? height : height * 2, corner, 'edge').subarray(0, width * height * 4) as Uint8ClampedArray,
    );
    const mask = drawPixels(width, height, edgePixels(width, height, corner, !all));
    if (!map || !mask) return;
    // WebKit keeps what a filter drew while its map was still loading.
    const image = new Image();
    image.src = map;
    await image.decode().catch(() => {});
    if (gone || size !== next) return;
    version++;
    const filters = ['a', 'b'].map((side) => {
      const filter = svgElement('filter', {
        id: `${id}-${version}${side}`,
        filterUnits: 'objectBoundingBox',
        primitiveUnits: 'objectBoundingBox',
        'color-interpolation-filters': 'sRGB',
      });
      fillBend(filter, map, width, height, rimShape(corner, 'edge').scale);
      return filter;
    });
    assets.replaceChildren(...filters);
    box.style.height = `${height}px`;
    for (const name of ['-webkit-mask', 'mask']) box.style.setProperty(name, `url(${mask}) 0 0 / 100% 100% no-repeat`);
    ready = true;
    show();
    // WebKit doesn't repaint once the map is there inside the filter, so point at it again.
    for (const wait of [60, 250]) setTimeout(show, wait);
  }

  function show(): void {
    if (gone) return;
    placed = '';
    place(last.dim, last.color);
    const seen = ready && drawn && !hidden;
    box.style.visibility = seen ? '' : 'hidden';
    box.style.opacity = seen ? '1' : '0';
  }

  function place(dim: number, color: string): void {
    last = { dim, color };
    if (!ready || !drawn) return;
    const { left, top } = sheet.getBoundingClientRect();
    const now = pageMove();
    const scale = now.scale / then.scale;
    const [cx, cy] = [innerWidth / 2, innerHeight / 2];
    const x = cx - cx * scale - left;
    const y = cy + now.y - (cy + then.y) * scale - top;
    const next = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    const state = `${next} ${dim.toFixed(3)} ${color}`;
    if (state === placed) return;
    placed = state;
    surface.style.transform = next;
    shade.style.background = color;
    shade.style.opacity = String(dim);
    // Safari caches what a filter drew, and only draws again for another one.
    flipped = !flipped;
    lens.style.filter = `url(#${id}-${version}${flipped ? 'b' : 'a'})`;
  }

  function draw(): void {
    timer = undefined;
    if (gone || !sheet.isConnected) return;
    stale = false;
    let from = pageMove();
    // On a new canvas, so the one that shows stays whole until this is done.
    let next: HTMLCanvasElement;
    let painting: Generator<void, boolean> | null = null;
    void shape();
    let before = performance.now();
    const go = () => {
      const start = performance.now();
      const budget = Math.min(40, Math.max(BUDGET, (start - before) * SHARE));
      before = start;
      const now = pageMove();
      if (now.scale !== from.scale || now.y !== from.y) {
        // The page is stepping back: half of it here and half of it there is no picture.
        from = now;
        painting = null;
        frameId = requestAnimationFrame(go);
        return;
      }
      if (!painting) {
        next = document.createElement('canvas');
        painting = paintBehind(next, sheet, words(), refresh);
      }
      while (performance.now() - start < budget) {
        const { done, value } = painting.next();
        if (!done) continue;
        void still(next).then((shown) => {
          frameId = 0;
          if (gone) return;
          // What was painted while it moved is no good any more.
          if (!stale) hidden = false;
          paintedAt = performance.now();
          drawn = value;
          then = from;
          const old = surface;
          surface.replaceWith(shown);
          surface = shown;
          release(old);
          show();
          if (stale) refresh();
        });
        return;
      }
      frameId = requestAnimationFrame(go);
    };
    frameId = requestAnimationFrame(go);
  }
  function refresh(): void {
    if (timer !== undefined || gone) return;
    // Starting over each time would never get it done on a slow phone, so what is being painted is finished first.
    if (frameId) {
      stale = true;
      return;
    }
    const wait = paintedAt + PAUSE - performance.now();
    if (wait > 0) timer = setTimeout(draw, wait);
    else draw();
  }

  return {
    refresh,
    place,
    hide() {
      hidden = true;
      if (frameId) stale = true;
      show();
    },
    destroy() {
      gone = true;
      clearTimeout(timer);
      cancelAnimationFrame(frameId);
      box.remove();
      release(surface);
    },
  };
}

export interface BentEdge {
  /** What's behind it changed, or it stands somewhere else now. */
  refresh(): void;
  /** Out of sight, for while something moves. It comes back after `refresh()`. */
  hide(): void;
  destroy(): void;
}
/** The bent edge of the sheet, for a panel of your own that lies on top of the page. */
export function bendEdge(
  element: HTMLElement,
  options: {
    /** Bend text as well. Default false. */
    text?: boolean;
    /** For a panel that shows all its edges, instead of one along the bottom. Default false. */
    whole?: boolean;
  } = {},
): BentEdge {
  const { refresh, hide, destroy } = mountBend(
    element,
    () => options.whole === true,
    () => options.text === true,
  );
  refresh();
  return { refresh, hide, destroy };
}
