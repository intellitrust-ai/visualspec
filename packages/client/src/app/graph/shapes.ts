import type { AnchorSide, LinkShape } from '@visualspec/protocol';
import type { Point } from './layout';

/**
 * The link shapes in the format of ADR-001 D2, and their conversion from and to points on the nodes. Pure functions,
 * without JointJS.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** An anchor: the side and the position along the side, from 0 (left or top) to 1. */
export interface Anchor {
  side: AnchorSide;
  at: number;
}

const SIDES: readonly AnchorSide[] = ['left', 'right', 'top', 'bottom'];

/** Reads an anchor written as `right` or `right 0.35`; `undefined` if it is not valid. */
export function parseAnchor(text: string | undefined): Anchor | undefined {
  if (!text) return undefined;
  const [side, at, ...rest] = text.split(' ');
  if (rest.length || !SIDES.includes(side as AnchorSide)) return undefined;
  const n = at === undefined ? 0.5 : Number(at);
  if (!Number.isFinite(n) || n < 0 || n > 1) return undefined;
  return { side: side as AnchorSide, at: n };
}

/** An anchor in the file's form: two decimals, and the side alone for the centre (ADR-001 D3). */
export function formatAnchor(a: Anchor): string {
  const at = Math.round(a.at * 100) / 100;
  return at === 0.5 ? a.side : `${a.side} ${at}`;
}

/**
 * The position of an anchor as percentages of the node box, from the top-left corner: it stays on the same point of
 * the side if the node changes size.
 */
export function anchorOffset(a: Anchor): { dx: string; dy: string } {
  const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
  switch (a.side) {
    case 'left':
      return { dx: '0%', dy: pct(a.at) };
    case 'right':
      return { dx: '100%', dy: pct(a.at) };
    case 'top':
      return { dx: pct(a.at), dy: '0%' };
    case 'bottom':
      return { dx: pct(a.at), dy: '100%' };
  }
}

/** The anchor on the side nearest to a point, whether the point is inside the node or outside. */
export function anchorAt(p: Point, box: Box): Anchor {
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  // The distance from the segment of every side: it holds also for a point outside the node.
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const cx = Math.min(right, Math.max(box.x, p.x));
  const cy = Math.min(bottom, Math.max(box.y, p.y));
  const distances: [AnchorSide, number][] = [
    ['left', Math.hypot(p.x - box.x, p.y - cy)],
    ['right', Math.hypot(p.x - right, p.y - cy)],
    ['top', Math.hypot(p.x - cx, p.y - box.y)],
    ['bottom', Math.hypot(p.x - cx, p.y - bottom)],
  ];
  const [side] = distances.reduce((a, b) => (b[1] < a[1] ? b : a));
  const at =
    side === 'left' || side === 'right'
      ? clamp01(box.height ? (p.y - box.y) / box.height : 0.5)
      : clamp01(box.width ? (p.x - box.x) / box.width : 0.5);
  return { side, at };
}

/**
 * The shape of a link laid out by ELK (ADR-007 D4): orthogonal route, vertices and anchors at the points where ELK
 * makes it start and end.
 */
export function elkShape(
  route: { start: Point; end: Point; bends: Point[] },
  from: Box,
  to: Box,
): LinkShape {
  return {
    route: 'orthogonal',
    ...(route.bends.length
      ? { points: route.bends.map((p) => [p.x, p.y] as [number, number]) }
      : {}),
    from: formatAnchor(anchorAt(route.start, from)),
    to: formatAnchor(anchorAt(route.end, to)),
  };
}

/** Tolerance within which two points are considered aligned: saved anchors are rounded (ADR-001 D3). */
const ALIGNED = 1.5;

/**
 * The orthogonal route through the vertices (ADR-001 D2, `orthogonal`): between two points that are not aligned a right
 * angle is added, which alternates the direction with respect to the previous segment. The first segment is horizontal
 * if the link starts from a left or right side. Returns the intermediate points, without the ends; an already
 * orthogonal route (like ELK's) stays the same.
 */
export function orthogonalRoute(
  start: Point,
  vertices: readonly Point[],
  end: Point,
  firstHorizontal: boolean,
): Point[] {
  const points = [start, ...vertices, end];
  const out: Point[] = [];
  let horizontal = firstHorizontal;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    if (dx <= ALIGNED && dy <= ALIGNED) {
      // Coinciding points: no segment.
    } else if (dx <= ALIGNED) {
      horizontal = true; // the segment is vertical: the next starts horizontal
    } else if (dy <= ALIGNED) {
      horizontal = false;
    } else {
      out.push(horizontal ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
      // The second segment goes in the other direction; the next resumes the first.
    }
    if (i + 1 < points.length - 1) out.push(b);
  }
  return out;
}

/**
 * Does the route, given by its points from source to target, pass inside one of the boxes enlarged by `margin`? An
 * orthogonal segment is compared exactly; an oblique one with the box that contains it, by excess.
 */
export function crossesBoxes(points: readonly Point[], boxes: readonly Box[], margin = 4): boolean {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const left = Math.min(a.x, b.x);
    const right = Math.max(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const bottom = Math.max(a.y, b.y);
    for (const r of boxes) {
      if (
        right > r.x - margin &&
        left < r.x + r.width + margin &&
        bottom > r.y - margin &&
        top < r.y + r.height + margin
      )
        return true;
    }
  }
  return false;
}
