import { wheelPixels, wheelZoom } from './diagram';

describe('rotella del mouse', () => {
  it('converte righe e pagine in pixel', () => {
    expect(wheelPixels({ deltaX: 4, deltaY: -10, deltaMode: 0 }, 600)).toEqual({ x: 4, y: -10 });
    expect(wheelPixels({ deltaX: 0, deltaY: 3, deltaMode: 1 }, 600)).toEqual({ x: 0, y: 48 });
    expect(wheelPixels({ deltaX: 0, deltaY: 1, deltaMode: 2 }, 600)).toEqual({ x: 0, y: 600 });
  });
});

describe('zoom con la rotella', () => {
  it('uno scatto verso di sé riduce, uno scatto in avanti ingrandisce, con un passo limitato', () => {
    expect(wheelZoom(100, false)).toBeLessThan(1);
    expect(wheelZoom(-100, false)).toBeGreaterThan(1.2);
    expect(wheelZoom(-100, false)).toBeLessThan(1.3);
    expect(wheelZoom(-1000, false)).toBe(wheelZoom(-100, false));
    expect(wheelZoom(0, true)).toBe(1);
  });
});
