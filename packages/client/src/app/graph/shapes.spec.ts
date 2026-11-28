import {
  crossesBoxes,
  anchorAt,
  anchorOffset,
  elkShape,
  formatAnchor,
  parseAnchor,
} from './shapes';

describe('forme dei collegamenti (ADR-001 D2)', () => {
  const box = { x: 100, y: 50, width: 200, height: 80 };

  it('legge e scrive gli ancoraggi: il lato da solo è il centro', () => {
    expect(parseAnchor('right')).toEqual({ side: 'right', at: 0.5 });
    expect(parseAnchor('top 0.25')).toEqual({ side: 'top', at: 0.25 });
    expect(parseAnchor('top 1.5')).toBeUndefined();
    expect(parseAnchor('middle')).toBeUndefined();
    expect(parseAnchor(undefined)).toBeUndefined();
    expect(formatAnchor({ side: 'left', at: 0.5 })).toBe('left');
    expect(formatAnchor({ side: 'left', at: 0.3333 })).toBe('left 0.33');
    expect(formatAnchor({ side: 'left', at: 0.499 })).toBe('left');
  });

  it("l'ancoraggio è proporzionale al riquadro del nodo", () => {
    expect(anchorOffset({ side: 'right', at: 0.35 })).toEqual({ dx: '100%', dy: '35%' });
    expect(anchorOffset({ side: 'bottom', at: 0.125 })).toEqual({ dx: '12.5%', dy: '100%' });
  });

  it('un punto si ancora al lato più vicino', () => {
    expect(anchorAt({ x: 300, y: 70 }, box)).toEqual({ side: 'right', at: 0.25 });
    expect(anchorAt({ x: 150, y: 130 }, box)).toEqual({ side: 'bottom', at: 0.25 });
    expect(anchorAt({ x: 102, y: 90 }, box)).toEqual({ side: 'left', at: 0.5 });
    // Fuori dal nodo la posizione resta sul lato.
    expect(anchorAt({ x: 120, y: 0 }, box)).toEqual({ side: 'top', at: 0.1 });
  });

  it('la forma di un percorso di ELK', () => {
    const to = { x: 400, y: 200, width: 100, height: 40 };
    expect(
      elkShape(
        {
          start: { x: 300, y: 70 },
          end: { x: 400, y: 220 },
          bends: [
            { x: 350, y: 70 },
            { x: 350, y: 220 },
          ],
        },
        box,
        to,
      ),
    ).toEqual({
      route: 'orthogonal',
      points: [
        [350, 70],
        [350, 220],
      ],
      from: 'right 0.25',
      to: 'left',
    });
  });
});

describe('un percorso che attraversa i nodi (ADR-007 D4)', () => {
  const box = { x: 100, y: 100, width: 50, height: 40 };
  it('riconosce i tratti che entrano in un riquadro, con il margine', () => {
    // Un tratto orizzontale sopra il riquadro, poi uno verticale che lo attraversa.
    expect(
      crossesBoxes(
        [
          { x: 0, y: 50 },
          { x: 300, y: 50 },
        ],
        [box],
      ),
    ).toBe(false);
    expect(
      crossesBoxes(
        [
          { x: 0, y: 50 },
          { x: 120, y: 50 },
          { x: 120, y: 300 },
        ],
        [box],
      ),
    ).toBe(true);
    // A 2 px dal bordo è dentro il margine di 4; a 10 no.
    expect(
      crossesBoxes(
        [
          { x: 0, y: 98 },
          { x: 300, y: 98 },
        ],
        [box],
      ),
    ).toBe(true);
    expect(
      crossesBoxes(
        [
          { x: 0, y: 90 },
          { x: 300, y: 90 },
        ],
        [box],
      ),
    ).toBe(false);
    expect(crossesBoxes([{ x: 0, y: 0 }], [box])).toBe(false);
  });
});
