import { wheelPixels } from './diagram';

describe('rotella del mouse', () => {
  it('converte righe e pagine in pixel', () => {
    expect(wheelPixels({ deltaX: 4, deltaY: -10, deltaMode: 0 }, 600)).toEqual({ x: 4, y: -10 });
    expect(wheelPixels({ deltaX: 0, deltaY: 3, deltaMode: 1 }, 600)).toEqual({ x: 0, y: 48 });
    expect(wheelPixels({ deltaX: 0, deltaY: 1, deltaMode: 2 }, 600)).toEqual({ x: 0, y: 600 });
  });
});
