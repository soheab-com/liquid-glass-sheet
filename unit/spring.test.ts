import { describe, expect, it } from 'vitest';
import { project, rubberBand } from '../src/spring.js';

describe('project', () => {
  it('projects a flick the way iOS does', () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000)).toBeCloseTo(-499, 0);
    expect(project(0)).toBe(0);
  });
});

describe('rubberBand', () => {
  it('gives less the further it is pulled', () => {
    const a = rubberBand(100, 800);
    const b = rubberBand(200, 800);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(100);
    expect(b - a).toBeLessThan(a);
  });
  it('stops dead at coefficient 0', () => {
    expect(rubberBand(100, 800, 0)).toBe(0);
  });
});
