import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, useReactFlow, type Edge, type EdgeProps } from '@xyflow/react';
import type { Route } from './types';

export type RelEdgeData = { type: string; route: Route; points: [number, number][] };
export type RelEdge = Edge<RelEdgeData, 'rel'>;

const STYLE: Record<string, React.CSSProperties> = {
  correlato: { stroke: '#2e86c1', strokeWidth: 1.6 },
  presuppone: { stroke: '#8e44ad', strokeWidth: 1.8, strokeDasharray: '8 4' },
  citazione: { stroke: '#909497', strokeWidth: 1.2, strokeDasharray: '2 3' },
  contenimento: { stroke: '#196f3d', strokeWidth: 2 },
};

type P = [number, number];
// percorso ortogonale attraverso gli snodi: un gomito tra ogni coppia di punti consecutivi
function orthoVertices(pts: P[]): P[] {
  const out: P[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = out[out.length - 1], [bx, by] = pts[i];
    if (ax !== bx && ay !== by) out.push(i % 2 ? [bx, ay] : [ax, by]);
    out.push(pts[i]);
  }
  return out;
}

export function RelationEdge(props: EdgeProps<RelEdge>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd } = props;
  const { setEdges, screenToFlowPosition } = useReactFlow();
  const route = data?.route ?? 'orthogonal';
  const points = data?.points ?? [];

  let path: string, labelX: number, labelY: number;
  if (points.length === 0 && route === 'orthogonal') {
    [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 4 });
  } else {
    const raw: P[] = [[sourceX, sourceY], ...points, [targetX, targetY]];
    const v = route === 'orthogonal' ? orthoVertices(raw) : raw;
    path = 'M' + v.map((p) => p.join(',')).join(' L');
    const mid = v[Math.floor(v.length / 2)], prev = v[Math.floor(v.length / 2) - 1] ?? mid;
    [labelX, labelY] = [(mid[0] + prev[0]) / 2, (mid[1] + prev[1]) / 2];
  }

  const setPoints = (fn: (p: P[]) => P[]) =>
    setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...(e.data as RelEdgeData), points: fn((e.data as RelEdgeData).points) } } : e)));

  const startDrag = (idx: number) => (ev: React.PointerEvent) => {
    ev.stopPropagation();
    const move = (m: PointerEvent) => {
      const p = screenToFlowPosition({ x: m.clientX, y: m.clientY });
      setPoints((pts) => pts.map((q, i) => (i === idx ? [Math.round(p.x), Math.round(p.y)] : q)));
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const type = data?.type ?? 'citazione';
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={{ ...STYLE[type], ...(selected ? { stroke: '#e67e22' } : {}) }} interactionWidth={14} />
      <EdgeLabelRenderer>
        <div className="edge-label" style={{ transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)` }}>{type}</div>
        {selected && points.map(([x, y], i) => (
          <div key={i} className="waypoint nodrag nopan" title="trascina; doppio clic per togliere"
            style={{ transform: `translate(-50%,-50%) translate(${x}px,${y}px)` }}
            onPointerDown={startDrag(i)}
            onDoubleClick={(e) => { e.stopPropagation(); setPoints((pts) => pts.filter((_, j) => j !== i)); }} />
        ))}
      </EdgeLabelRenderer>
    </>
  );
}

// inserisce un nuovo snodo nel segmento più vicino al punto cliccato
export function insertPoint(src: P, tgt: P, pts: P[], p: P): P[] {
  const all = [src, ...pts, tgt];
  let best = 0, bestD = Infinity;
  for (let i = 0; i < all.length - 1; i++) {
    const [ax, ay] = all[i], [bx, by] = all[i + 1];
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len));
    const d = (ax + t * dx - p[0]) ** 2 + (ay + t * dy - p[1]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const out = [...pts];
  out.splice(best, 0, p);
  return out;
}
