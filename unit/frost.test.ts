import { describe, expect, it } from 'vitest';
import { lensOf, look, SMALL, type Small, saturate, soften } from '../src/frost.js';

const picture = (width: number, height: number, color: (x: number, y: number) => number[]): Small => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
};
const at = ({ data, width }: Small, x: number, y: number) => [
  ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3),
];

describe('soften', () => {
  it('leaves one colour as it is, up to the edges', () => {
    const flat = picture(20, 12, () => [200, 30, 60]);
    soften(flat, 5);
    for (const [x, y] of [
      [0, 0],
      [19, 11],
      [10, 6],
    ] as const)
      expect(at(flat, x, y)).toEqual([200, 30, 60]);
  });
  it('mixes two colours where they meet, and not far from there', () => {
    const halves = picture(60, 8, (x) => (x < 30 ? [0, 0, 0] : [200, 200, 200]));
    soften(halves, 4);
    expect(at(halves, 2, 4)).toEqual([0, 0, 0]);
    expect(at(halves, 57, 4)).toEqual([200, 200, 200]);
    expect(Math.abs(at(halves, 30, 4)[0]! - 100)).toBeLessThan(25);
  });
});

describe('saturate', () => {
  it('keeps grey and strengthens colours', () => {
    const two = picture(2, 1, (x) => (x ? [180, 100, 100] : [90, 90, 90]));
    saturate(two, 1.7);
    expect(at(two, 0, 0)).toEqual([90, 90, 90]);
    expect(at(two, 1, 0)[0]).toBeGreaterThan(200);
    expect(at(two, 1, 0)[1]).toBeLessThan(90);
  });
});

describe('lensOf', () => {
  const of = (shift: Float32Array, column: number, row: number) => [
    shift[(row * 40 + column) * 2]!,
    shift[(row * 40 + column) * 2 + 1]!,
  ];
  it('looks inward at every edge and straight ahead in the middle', () => {
    const shift = lensOf(40, 40, 400, 400, 100, 60, true, true);
    expect(of(shift, 20, 20)).toEqual([0, 0]);
    expect(of(shift, 0, 20)[0]).toBeGreaterThan(30);
    expect(of(shift, 39, 20)[0]).toBeLessThan(-30);
    expect(of(shift, 20, 0)[1]).toBeGreaterThan(30);
    expect(of(shift, 20, 39)[1]).toBeLessThan(-30);
  });
  it('bends each way by itself when it goes deeper than the corners', () => {
    const shift = lensOf(40, 40, 400, 400, 200, 60, true, false);
    expect(of(shift, 3, 3)[0]).toBeCloseTo(of(shift, 3, 15)[0]!);
    expect(of(shift, 3, 3)[1]).toBeCloseTo(of(shift, 15, 3)[1]!);
  });
  it('has no edge at the bottom of a sheet that goes on below the screen', () => {
    expect(of(lensOf(40, 40, 400, 400, 100, 60, false, true), 20, 39)).toEqual([0, 0]);
  });
});

describe('look', () => {
  const ramp = picture(50, 50, (x, y) => [x * 4, y * 4, 0]);
  const draw = (shift: Float32Array, spot = { x: 0, y: 0, scale: 1 }) => {
    const to = picture(50, 50, () => [0, 0, 0]);
    look(ramp, to, shift, 50 * SMALL, 50 * SMALL, spot);
    return to;
  };
  it('shows the page as it is without a bend', () => {
    expect(at(draw(new Float32Array(5000)), 20, 30)).toEqual([80, 120, 0]);
  });
  it('follows where the page is', () => {
    expect(at(draw(new Float32Array(5000), { x: -5 * SMALL, y: 10 * SMALL, scale: 1 }), 20, 30)).toEqual([100, 80, 0]);
  });
  it('shows what the bend points at, and never past the end', () => {
    expect(at(draw(new Float32Array(5000).fill(5 * SMALL)), 20, 30)).toEqual([100, 140, 0]);
    expect(at(draw(new Float32Array(5000).fill(500 * SMALL)), 20, 30)).toEqual([196, 196, 0]);
  });
});
