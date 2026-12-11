import { describe, expect, it } from 'vitest';
import { clampWidth } from './resizer';

describe('clampWidth', () => {
  it('keeps the panel between the minimum and the maximum fraction of the container', () => {
    expect(clampWidth(300, 1000, 160, 0.6)).toBe(300);
    expect(clampWidth(50, 1000, 160, 0.6)).toBe(160);
    expect(clampWidth(900, 1000, 160, 0.6)).toBe(600);
    expect(clampWidth(900, 1000, 240, 0.7)).toBe(700);
    // In a narrow container the minimum applies anyway.
    expect(clampWidth(400, 200, 160, 0.6)).toBe(160);
  });
});
