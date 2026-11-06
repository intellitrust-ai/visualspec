import type { Layout, EdgeLayout } from './types';

// formato di ADR-001: una riga per elemento, ordinate per vista, tipo e chiave, coordinate intere
export function serialize(view: string, l: Layout): string {
  const lines = ['%% visualspec:layout v1'];
  for (const id of Object.keys(l.nodes).sort())
    lines.push(`%% ${view} node ${id} ${JSON.stringify({ x: Math.round(l.nodes[id].x), y: Math.round(l.nodes[id].y) })}`);
  for (const key of Object.keys(l.edges).sort()) {
    const e = l.edges[key];
    lines.push(`%% ${view} edge ${key} ${JSON.stringify({ route: e.route, points: e.points.map(([x, y]) => [Math.round(x), Math.round(y)]), from: e.from, to: e.to })}`);
  }
  return lines.join('\n');
}

export function parse(text: string | null, view: string): Layout {
  const l: Layout = { nodes: {}, edges: {} };
  for (const line of (text ?? '').split('\n')) {
    const m = line.match(/^%% (\S+) (node|edge) (\S+) (\{.*\})$/);
    if (!m || m[1] !== view) continue; // righe non interpretabili: il prototipo le ignora (l'app vera le conserva)
    try {
      const v = JSON.parse(m[4]);
      if (m[2] === 'node') l.nodes[m[3]] = v; else l.edges[m[3]] = v as EdgeLayout;
    } catch { /* ignorata */ }
  }
  return l;
}
