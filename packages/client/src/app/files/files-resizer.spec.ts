import { describe, expect, it } from 'vitest';
import { MIN_WIDTH, clampWidth } from './files-resizer';

describe('clampWidth', () => {
  it("tiene l'elenco tra il minimo e il 60% della pagina", () => {
    expect(clampWidth(300, 1000)).toBe(300);
    expect(clampWidth(50, 1000)).toBe(MIN_WIDTH);
    expect(clampWidth(900, 1000)).toBe(600);
    // In una pagina stretta vale comunque il minimo.
    expect(clampWidth(400, 200)).toBe(MIN_WIDTH);
  });
});
