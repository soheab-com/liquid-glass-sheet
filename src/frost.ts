// Blurry glass that bends. What is blurred has no detail, so the page behind is painted small, blurred once, and bent
// here pixel by pixel for every place the sheet is in: a few thousand pixels, where a filter would draw millions.

/** Pixels of the page for each one painted. */
export const SMALL = 4;

export interface Small {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** @internal Blurs in place by going over it three times with a box, which is close to a real blur of `sigma` pixels. */
export function soften({ data, width, height }: Small, sigma: number): void {
  const reach = Math.round(Math.sqrt(sigma * sigma + 0.25) - 0.5);
  if (reach < 1) return;
  const line = new Float32Array(Math.max(width, height));
  const pass = (from: number, step: number, length: number) => {
    const at = (i: number) => data[from + Math.min(length - 1, Math.max(0, i)) * step]!;
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      line[i] = sum / (reach * 2 + 1);
      sum += at(i + reach + 1) - at(i - reach);
    }
    for (let i = 0; i < length; i++) data[from + i * step] = line[i]!;
  };
  for (let channel = 0; channel < 3; channel++)
    for (let round = 0; round < 3; round++) {
      for (let y = 0; y < height; y++) pass(y * width * 4 + channel, 4, width);
      for (let x = 0; x < width; x++) pass(x * 4 + channel, width * 4, height);
    }
}

/** @internal As CSS `saturate()` does it, so it matches the frosted glass around it. */
export function saturate({ data }: Small, amount: number): void {
  if (amount === 1) return;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const grey = (0.213 * r + 0.715 * g + 0.072 * b) * (1 - amount);
    data[i] = grey + r * amount;
    data[i + 1] = grey + g * amount;
    data[i + 2] = grey + b * amount;
  }
}

/**
 * @internal How far from itself each pixel of a surface looks, in pixels of the page: x and y in turn. It looks further
 * inward the closer it is to an edge, from `depth` on, by `pull` at most. Without `whole` the bottom is no edge. With
 * `round` it goes around the corners, for a `depth` no bigger than those. Deeper, that would draw a line where it ends.
 */
export function lensOf(
  columns: number,
  rows: number,
  width: number,
  height: number,
  depth: number,
  pull: number,
  whole: boolean,
  round: boolean,
): Float32Array {
  const bend = (into: number) => (1 - Math.sqrt(1 - Math.min(1, into / depth) ** 2)) * pull;
  const shift = new Float32Array(columns * rows * 2);
  for (let row = 0; row < rows; row++) {
    const y = ((row + 0.5) / rows) * height;
    const low = whole && y > height / 2;
    const ny = Math.max(0, depth - (low ? height - y : y));
    for (let column = 0; column < columns; column++) {
      const x = ((column + 0.5) / columns) * width;
      const right = x > width / 2;
      const nx = Math.max(0, depth - (right ? width - x : x));
      const length = Math.hypot(nx, ny);
      if (!length) continue;
      const i = (row * columns + column) * 2;
      const [dx, dy] = round ? [(nx / length) * bend(length), (ny / length) * bend(length)] : [bend(nx), bend(ny)];
      shift[i] = right ? -dx : dx;
      shift[i + 1] = low ? -dy : dy;
    }
  }
  return shift;
}

/** Where the painted page is, seen from the surface: how much bigger than painted, and how far to the right and down. */
export interface Spot {
  x: number;
  y: number;
  scale: number;
}
/** @internal Draws the page as the surface bends it. */
export function look(
  from: Small,
  to: Small,
  shift: Float32Array,
  width: number,
  height: number,
  { x: left, y: top, scale }: Spot,
): void {
  const { data, width: across, height: down } = from;
  const per = 1 / (scale * SMALL);
  for (let row = 0; row < to.height; row++)
    for (let column = 0; column < to.width; column++) {
      const i = row * to.width + column;
      const x = (((column + 0.5) / to.width) * width + shift[i * 2]! - left) * per - 0.5;
      const y = (((row + 0.5) / to.height) * height + shift[i * 2 + 1]! - top) * per - 0.5;
      const px = Math.min(across - 1, Math.max(0, x));
      const py = Math.min(down - 1, Math.max(0, y));
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const x1 = Math.min(across - 1, x0 + 1);
      const y1 = Math.min(down - 1, y0 + 1);
      const fx = px - x0;
      const fy = py - y0;
      const a = (y0 * across + x0) * 4;
      const b = (y0 * across + x1) * 4;
      const c = (y1 * across + x0) * 4;
      const d = (y1 * across + x1) * 4;
      const o = i * 4;
      for (let channel = 0; channel < 3; channel++) {
        const upper = data[a + channel]! * (1 - fx) + data[b + channel]! * fx;
        const lower = data[c + channel]! * (1 - fx) + data[d + channel]! * fx;
        to.data[o + channel] = upper * (1 - fy) + lower * fy;
      }
      to.data[o + 3] = 255;
    }
}
