import { expect, test } from 'vitest';
import { edgePixels } from '../src/bend.js';

const alpha = (data: Uint8ClampedArray, width: number, x: number, y: number) => data[(y * width + x) * 4 + 3]!;

test('along the bottom, the edge shows at the top and sides, and fades out on the way down', () => {
  const mask = edgePixels(200, 100, 30, true);
  expect(alpha(mask, 200, 100, 0)).toBeGreaterThan(240);
  expect(alpha(mask, 200, 100, 60)).toBe(0);
  expect(alpha(mask, 200, 0, 40)).toBeGreaterThan(alpha(mask, 200, 0, 80));
  expect(alpha(mask, 200, 0, 99)).toBeLessThan(5);
});

test('a card has it on all sides', () => {
  const mask = edgePixels(200, 200, 30, false);
  for (const [x, y] of [
    [100, 0],
    [100, 199],
    [0, 100],
    [199, 100],
  ] as const)
    expect(alpha(mask, 200, x, y)).toBeGreaterThan(240);
  expect(alpha(mask, 200, 100, 100)).toBe(0);
});
