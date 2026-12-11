import {
  crossesBoxes,
  anchorAt,
  anchorOffset,
  elkShape,
  formatAnchor,
  parseAnchor,
} from './shapes';

describe('link shapes (ADR-001 D2)', () => {
  const box = { x: 100, y: 50, width: 200, height: 80 };

  it('reads and writes anchors: the side alone is the centre', () => {
    expect(parseAnchor('right')).toEqual({ side: 'right', at: 0.5 });
    expect(parseAnchor('top 0.25')).toEqual({ side: 'top', at: 0.25 });
    expect(parseAnchor('top 1.5')).toBeUndefined();
    expect(parseAnchor('middle')).toBeUndefined();
    expect(parseAnchor(undefined)).toBeUndefined();
    expect(formatAnchor({ side: 'left', at: 0.5 })).toBe('left');
    expect(formatAnchor({ side: 'left', at: 0.3333 })).toBe('left 0.33');
    expect(formatAnchor({ side: 'left', at: 0.499 })).toBe('left');
  });

  it('the anchor is proportional to the node box', () => {
    expect(anchorOffset({ side: 'right', at: 0.35 })).toEqual({ dx: '100%', dy: '35%' });
    expect(anchorOffset({ side: 'bottom', at: 0.125 })).toEqual({ dx: '12.5%', dy: '100%' });
  });

  it('a point is anchored to the nearest side', () => {
    expect(anchorAt({ x: 300, y: 70 }, box)).toEqual({ side: 'right', at: 0.25 });
    expect(anchorAt({ x: 150, y: 130 }, box)).toEqual({ side: 'bottom', at: 0.25 });
    expect(anchorAt({ x: 102, y: 90 }, box)).toEqual({ side: 'left', at: 0.5 });
    // Outside the node the position stays on the side.
    expect(anchorAt({ x: 120, y: 0 }, box)).toEqual({ side: 'top', at: 0.1 });
  });

  it('the shape of an ELK route', () => {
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

describe('a route that crosses the nodes (ADR-007 D4)', () => {
  const box = { x: 100, y: 100, width: 50, height: 40 };
  it('recognises the segments that enter a box, with the margin', () => {
    // A horizontal segment above the box, then a vertical one that crosses it.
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
    // At 2 px from the border it is inside the margin of 4; at 10 it is not.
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
