import type { LayoutDirection, RelationKindName, View } from '@visualspec/protocol';
import type { FormatNotation } from './notation';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';

/**
 * Il layout automatico di una vista (ADR-007 D1): il grafo da passare a ELK e la lettura del risultato. Funzioni
 * pure: ELK gira in un web worker (`layout-engine.ts`).
 */

export interface Point {
  x: number;
  y: number;
}

/** Il risultato del layout: posizione di ogni nodo e percorso di ogni collegamento che ha contato per il layout. */
export interface Layout {
  nodes: Map<string, Point>;
  /** Punti di partenza e di arrivo sul bordo dei nodi e snodi intermedi del percorso ortogonale di ELK. */
  links: Map<string, { start: Point; end: Point; bends: Point[] }>;
}

export type Direction = LayoutDirection;

/**
 * La direzione predefinita (ADR-007 D1), dalla struttura dei nodi interni, non dal formato: la vista d'insieme
 * dall'alto in basso; da sinistra a destra una vista con un contenitore di parti (un ADR e le sue decisioni, una change),
 * così le parti stanno in colonna; dall'alto in basso una vista con un elemento il cui tipo contiene elementi autonomi
 * (i requisiti, una capability), così la gerarchia scende; da sinistra a destra le altre (i piani).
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

/** La direzione in cui si dispone una vista: quella scelta dall'utente, o la predefinita. */
export const directionOf = (
  view: Pick<View, 'id' | 'nodes' | 'direction'>,
  format: FormatNotation,
): Direction => view.direction ?? defaultDirection(view, format);

const ELK_DIRECTION: Record<Direction, string> = { down: 'DOWN', right: 'RIGHT', up: 'UP' };

/** Ordine deterministico degli identificatori, con i numeri confrontati come numeri (`Req-2` prima di `Req-10`). */
export const byId = (a: string, b: string) =>
  a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);

/** I collegamenti che contano per il layout: relazioni tipizzate e contenimenti, non le citazioni (ADR-007 D1). */
export const shapesLayout = (kind: RelationKindName) => kind !== 'citation';

/**
 * Il grafo per ELK. Nodi e collegamenti sono ordinati per identificatore e per chiave, così gli stessi dati danno
 * lo stesso layout (ADR-007 D1). Dall'alto in basso e da sinistra a destra, i collegamenti sono orientati dagli
 * elementi del documento verso i nodi esterni, che così stanno dopo. Dal basso verso l'alto le relazioni seguono il
 * loro verso, così le frecce salgono, e il contenimento va dal figlio al padre, così i figli stanno sotto.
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

/** Legge il risultato di ELK. Un collegamento invertito per il layout (`elkGraph`) torna nel suo verso. */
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
