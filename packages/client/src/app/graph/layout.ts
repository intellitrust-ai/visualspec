import type { LayoutDirection, RelationKindName, View } from '@visualspec/protocol';
import type { FormatNotation } from './notation';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';

/**
 * The automatic layout of a view (ADR-007 D1): the graph to pass to ELK and the reading of the result. Pure functions:
 * ELK runs in a web worker (`layout-engine.ts`).
 */

export interface Point {
  x: number;
  y: number;
}

/** The layout result: position of every node and route of every link that counted for the layout. */
export interface Layout {
  nodes: Map<string, Point>;
  /** Start and end points on the nodes' border and intermediate vertices of ELK's orthogonal route. */
  links: Map<string, { start: Point; end: Point; bends: Point[] }>;
}

export type Direction = LayoutDirection;

/**
 * The default direction (ADR-007 D1), from the structure of the internal nodes, not from the format: the overview top
 * to bottom; left to right a view with a container of parts (an ADR and its decisions, a change), so the parts stand in
 * a column; top to bottom a view with an element whose type contains autonomous elements (the requirements, a
 * capability), so the hierarchy goes down; left to right the others (the plans).
 */
export function defaultDirection(
  view: Pick<View, 'id' | 'nodes'>,
  format: FormatNotation,
): Direction {
  if (view.id === 'all') return 'down';
  const internal = view.nodes.filter((n) => !n.external && !n.part);
  if (internal.some((n) => n.parts !== undefined)) return 'right';
  return internal.some((n) => format.hasAutonomous(n.type)) ? 'down' : 'right';
}

/** The direction a view is laid out in: the one chosen by the user, or the default. */
export const directionOf = (
  view: Pick<View, 'id' | 'nodes' | 'direction'>,
  format: FormatNotation,
): Direction => view.direction ?? defaultDirection(view, format);

const ELK_DIRECTION: Record<Direction, string> = { down: 'DOWN', right: 'RIGHT', up: 'UP' };

/** Deterministic order of identifiers, with numbers compared as numbers (`Req-2` before `Req-10`). */
export const byId = (a: string, b: string) =>
  a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);

/** The links that count for the layout: typed relations and containments, not citations (ADR-007 D1). */
export const shapesLayout = (kind: RelationKindName) => kind !== 'citation';

/**
 * The graph for ELK. Nodes and links are sorted by identifier and by key, so the same data give the same layout
 * (ADR-007 D1). Top to bottom and left to right, links are oriented from the document's elements towards the external
 * nodes, which so come after. Bottom to top relations follow their direction, so arrows go up, and containment goes
 * from child to parent, so children stay below.
 */
export function elkGraph(
  view: View,
  sizes: Map<string, { width: number; height: number }>,
  direction: Direction,
): ElkNode {
  const external = new Set(view.nodes.filter((n) => n.external).map((n) => n.id));
  const children: ElkNode[] = view.nodes
    .map((n) => ({ id: n.id, ...(sizes.get(n.id) ?? { width: 200, height: 60 }) }))
    .sort((a, b) => byId(a.id, b.id));
  const edges: ElkExtendedEdge[] = view.links
    .filter((l) => shapesLayout(l.kind) && l.from !== l.to && sizes.has(l.from) && sizes.has(l.to))
    .sort((a, b) => byId(a.key, b.key))
    .map((l) => {
      const reverse =
        direction === 'up' ? l.kind === 'containment' : external.has(l.from) && !external.has(l.to);
      return { id: l.key, sources: [reverse ? l.to : l.from], targets: [reverse ? l.from : l.to] };
    });
  return {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': ELK_DIRECTION[direction],
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': '[top=20,left=20,bottom=20,right=20]',
      'elk.spacing.nodeNode': '30',
      'elk.spacing.edgeEdge': '12',
      'elk.spacing.componentComponent': '50',
      'elk.layered.spacing.nodeNodeBetweenLayers': '70',
      'elk.layered.spacing.edgeNodeBetweenLayers': '20',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children,
    edges,
  };
}

/** Reads ELK's result. A link reversed for the layout (`elkGraph`) goes back to its direction. */
export function readLayout(result: ElkNode, view: View): Layout {
  const nodes = new Map<string, Point>();
  for (const c of result.children ?? [])
    nodes.set(c.id, { x: Math.round(c.x ?? 0), y: Math.round(c.y ?? 0) });
  const from = new Map(view.links.map((l) => [l.key, l.from]));
  const links: Layout['links'] = new Map();
  for (const e of (result.edges ?? []) as ElkExtendedEdge[]) {
    const s = e.sections?.[0];
    if (!s) continue;
    const round = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });
    let start = round(s.startPoint);
    let end = round(s.endPoint);
    let bends = (s.bendPoints ?? []).map(round);
    if (e.sources[0] !== from.get(e.id)) {
      [start, end] = [end, start];
      bends = bends.reverse();
    }
    links.set(e.id, { start, end, bends });
  }
  return { nodes, links };
}
