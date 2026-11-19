import { describe, expect, it } from 'vitest';
import { clampWidth } from './resizer';

describe('clampWidth', () => {
  it('tiene il pannello tra il minimo e la frazione massima del contenitore', () => {
    expect(clampWidth(300, 1000, 160, 0.6)).toBe(300);
    expect(clampWidth(50, 1000, 160, 0.6)).toBe(160);
    expect(clampWidth(900, 1000, 160, 0.6)).toBe(600);
    expect(clampWidth(900, 1000, 240, 0.7)).toBe(700);
    // In un contenitore stretto vale comunque il minimo.
    expect(clampWidth(400, 200, 160, 0.6)).toBe(160);
  });
});
