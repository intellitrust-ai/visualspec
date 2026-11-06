import ELK, { type ElkNode, type ElkExtendedEdge } from 'elkjs/lib/elk.bundled.js';
import type { Graph, Layout, Element, Relation } from './types';
import { REQ_W, REQ_H, ADR_W, ADR_HEAD, ROW_H, adrHeight } from './types';

const elk = new ELK();

// estremo di una relazione nella vista principale: nodo + maniglia (la riga della decisione, se c'è)
export function endpoint(id: string, side: 'r' | 'l') {
  const [node, dec] = id.split('/');
  return { node, handle: dec ? `${dec}:${side}` : side };
}

// relazioni mostrate nella vista principale: si omettono quelle interne a uno stesso ADR
export const mainRelations = (g: Graph): Relation[] =>
  g.relations.filter((r) => r.from.split('/')[0] !== r.to.split('/')[0]);

export async function autoLayout(g: Graph): Promise<Record<string, { x: number; y: number }>> {
  const children: ElkNode[] = g.elements.map((e: Element) => {
    if (e.kind === 'requirement') return { id: e.id, width: REQ_W, height: REQ_H };
    return {
      id: e.id, width: ADR_W, height: adrHeight(e),
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: (e.decisions ?? []).flatMap((d, i) => {
        const k = d.id.split('/')[1], y = ADR_HEAD + ROW_H * i + ROW_H / 2;
        return [
          { id: `${e.id}:${k}:l`, x: 0, y, width: 1, height: 1, layoutOptions: { 'elk.port.side': 'WEST' } },
          { id: `${e.id}:${k}:r`, x: ADR_W, y, width: 1, height: 1, layoutOptions: { 'elk.port.side': 'EAST' } },
        ];
      }),
    };
  });
  const port = (id: string, side: 'r' | 'l') => { const ep = endpoint(id, side); return ep.handle.includes(':') ? `${ep.node}:${ep.handle}` : ep.node; };
  const edges: ElkExtendedEdge[] = mainRelations(g).map((r) => ({ id: r.key, sources: [port(r.from, 'r')], targets: [port(r.to, 'l')] }));
  const res = await elk.layout({
    id: 'root', children, edges,
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '90', 'elk.spacing.nodeNode': '30',
    },
  });
  return Object.fromEntries((res.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]));
}

// posizioni finali: quelle salvate restano; i nodi nuovi prendono la posizione ELK, spostata a destra dei salvati
export async function positions(g: Graph, saved: Layout) {
  const t0 = performance.now();
  const auto = await autoLayout(g);
  const elkMs = performance.now() - t0;
  const savedIds = g.elements.map((e) => e.id).filter((id) => saved.nodes[id]);
  const fresh = g.elements.map((e) => e.id).filter((id) => !saved.nodes[id]);
  let dx = 0;
  if (savedIds.length && fresh.length) {
    const maxX = Math.max(...savedIds.map((id) => saved.nodes[id].x)) + ADR_W + 150;
    dx = maxX - Math.min(...fresh.map((id) => auto[id].x));
  }
  const pos: Record<string, { x: number; y: number }> = {};
  for (const id of savedIds) pos[id] = saved.nodes[id];
  for (const id of fresh) pos[id] = { x: auto[id].x + dx, y: auto[id].y };
  return { pos, elkMs };
}
