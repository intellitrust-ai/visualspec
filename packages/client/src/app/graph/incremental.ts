import type { RelationKindName } from '@visualspec/protocol';
import { byId, shapesLayout, type Direction, type Point } from './layout';
import type { Box } from './shapes';

/**
 * Incremental placement in a fixed view (ADR-007 D3): nodes without a saved position are added without moving the
 * others, and without ELK. Pure and deterministic function.
 */

/** Distance between neighbouring nodes and between one level and the next, as in the automatic layout (`layout.ts`). */
const GAP = 30;
const LAYER = 70;
/** Free margin around every node: a new node does not come closer. */
const MARGIN = 20;
/** Limit to the attempts for a node: beyond it, the node stays where the last attempt took it. */
const MAX_TRIES = 2000;

export interface IncrementalInput {
  direction: Direction;
  /** The nodes already placed. */
  placed: ReadonlyMap<string, Box>;
  /** The nodes to place, with their size. */
  sizes: ReadonlyMap<string, { width: number; height: number }>;
  /** The view's links; citations do not count. */
  links: readonly { from: string; to: string; kind: RelationKindName }[];
}

/** The positions of the new nodes, handled in identifier order (ADR-007 D3). */
export function placeNew(input: IncrementalInput): Map<string, Point> {
  const { direction } = input;
  /** Top to bottom and bottom to top the levels follow each other along `y`. */
  const down = direction !== 'right';
  const boxes = new Map(input.placed);
  const links = input.links.filter((l) => shapesLayout(l.kind) && l.from !== l.to);
  const out = new Map<string, Point>();
  // The band of nodes without links: below the area taken before adding the new nodes, from left to right.
  const area = bounds([...input.placed.values()]);
  const band: Point = area ? { x: area.x, y: area.y + area.height + LAYER } : { x: 0, y: 0 };

  for (const id of [...input.sizes.keys()].sort(byId)) {
    const { width, height } = input.sizes.get(id)!;
    let start: Point;
    /** The search for free space proceeds along the axis across the view direction, or along the band. */
    let alongX = down;
    const parentLink = links.find(
      (l) => l.kind === 'containment' && l.to === id && boxes.has(l.from),
    );
    const placedBox = (n: string) => boxes.get(n);
    /** The nodes already placed the node points to, and those pointing to it. */
    const targets = links
      .filter((l) => l.from === id)
      .map((l) => placedBox(l.to))
      .filter((b): b is Box => !!b);
    const sources = links
      .filter((l) => l.to === id)
      .map((l) => placedBox(l.from))
      .filter((b): b is Box => !!b);
    const neighbours = [...targets, ...sources];
    if (parentLink) {
      // A child goes after the parent (below, also bottom to top), beside the other children already placed.
      const parent = boxes.get(parentLink.from)!;
      const siblings = links
        .filter((l) => l.kind === 'containment' && l.from === parentLink.from && l.to !== id)
        .map((l) => boxes.get(l.to))
        .filter((b): b is Box => !!b);
      start = down
        ? {
            x: siblings.length ? Math.max(...siblings.map((b) => b.x + b.width)) + GAP : parent.x,
            y: parent.y + parent.height + LAYER,
          }
        : {
            x: parent.x + parent.width + LAYER,
            y: siblings.length ? Math.max(...siblings.map((b) => b.y + b.height)) + GAP : parent.y,
          };
    } else if (neighbours.length) {
      // Near the linked nodes, after them in the view direction.
      const cx = average(neighbours.map((b) => b.x + b.width / 2));
      const cy = average(neighbours.map((b) => b.y + b.height / 2));
      if (direction === 'up') {
        // Arrows go up: below the nodes it points to, otherwise above those pointing to it.
        start = targets.length
          ? { x: cx - width / 2, y: Math.max(...targets.map((b) => b.y + b.height)) + LAYER }
          : { x: cx - width / 2, y: Math.min(...sources.map((b) => b.y)) - LAYER - height };
      } else {
        start = down
          ? { x: cx - width / 2, y: Math.max(...neighbours.map((b) => b.y + b.height)) + LAYER }
          : { x: Math.max(...neighbours.map((b) => b.x + b.width)) + LAYER, y: cy - height / 2 };
      }
    } else {
      // Without links: in the band below the area taken by the view.
      start = band;
      alongX = true;
    }
    const at = freeSpot(
      { x: Math.round(start.x), y: Math.round(start.y), width, height },
      boxes,
      alongX,
    );
    boxes.set(id, at);
    out.set(id, { x: at.x, y: at.y });
  }
  return out;
}

/**
 * The first free space starting from `box`: as long as the node overlaps another (with the margin), it is moved past
 * that node along the cross axis (`x` for top-to-bottom views). Jumping past the node in the way guarantees that the
 * search always advances.
 */
function freeSpot(box: Box, boxes: ReadonlyMap<string, Box>, down: boolean): Box {
  const b = { ...box };
  for (let i = 0; i < MAX_TRIES; i++) {
    const hit = [...boxes.values()].find((o) => overlaps(b, o));
    if (!hit) return b;
    if (down) b.x = hit.x + hit.width + MARGIN;
    else b.y = hit.y + hit.height + MARGIN;
  }
  return b;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + MARGIN &&
  b.x < a.x + a.width + MARGIN &&
  a.y < b.y + b.height + MARGIN &&
  b.y < a.y + a.height + MARGIN;

const average = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

function bounds(boxes: Box[]): Box | undefined {
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}
