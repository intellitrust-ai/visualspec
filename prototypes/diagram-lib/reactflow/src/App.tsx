import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, MiniMap, Panel, ConnectionMode, MarkerType,
  useNodesState, useEdgesState, useReactFlow, useNodesInitialized, type Connection, type Edge,
} from '@xyflow/react';
import small from '../../data/graph.json';
import large from '../../data/graph-large.json';
import type { Graph, Layout } from './types';
import { RequirementNode, AdrNode, type ElNode } from './nodes';
import { RelationEdge, insertPoint, type RelEdge, type RelEdgeData } from './edge';
import { endpoint, mainRelations, positions } from './layout';
import { serialize, parse } from './serialize';

const isLarge = new URLSearchParams(location.search).has('large');
const graph = (isLarge ? large : small) as unknown as Graph;
const STORE = `vs-proto-rf-layout-${isLarge ? 'large' : 'small'}`;
const nodeTypes = { req: RequirementNode, adr: AdrNode };
const edgeTypes = { rel: RelationEdge };

function buildEdges(g: Graph, saved: Layout): RelEdge[] {
  return mainRelations(g).map((r) => {
    const s = endpoint(r.from, 'r'), t = endpoint(r.to, 'l'), sv = saved.edges[r.key];
    return {
      id: r.key, type: 'rel', source: s.node, target: t.node,
      sourceHandle: sv?.from ?? s.handle, targetHandle: sv?.to ?? t.handle,
      markerEnd: r.type === 'contenimento' ? undefined : { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      data: { type: r.type, route: sv?.route ?? 'orthogonal', points: sv?.points ?? [] },
    };
  });
}

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState<ElNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<RelEdge>([]);
  const { screenToFlowPosition, getNode, fitView } = useReactFlow();
  const [stats, setStats] = useState('');
  const [showText, setShowText] = useState(false);
  const renderStart = useRef(0), elkMs = useRef(0), measured = useRef(false);
  const initialized = useNodesInitialized();

  const load = useCallback(async (saved: Layout) => {
    const { pos, elkMs: ms } = await positions(graph, saved);
    elkMs.current = ms; measured.current = false; renderStart.current = performance.now();
    setNodes(graph.elements.map((el) => ({ id: el.id, type: el.kind === 'adr' ? 'adr' : 'req', position: pos[el.id], data: { el } })));
    setEdges(buildEdges(graph, saved));
  }, [setNodes, setEdges]);

  useEffect(() => { load(parse(localStorage.getItem(STORE), 'main')); }, [load]);

  // primo rendering: dal setNodes a quando React Flow ha misurato tutti i nodi
  useEffect(() => {
    if (initialized && !measured.current && nodes.length) {
      measured.current = true;
      requestAnimationFrame(() => {
        const s = `${nodes.length} nodi, ${edges.length} collegamenti · ELK ${elkMs.current.toFixed(0)} ms · rendering ${(performance.now() - renderStart.current).toFixed(0)} ms`;
        console.log('[proto-rf]', s); setStats(s); fitView();
      });
    }
  }, [initialized, nodes.length, edges.length, fitView]);

  const layout: Layout = useMemo(() => ({
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n.position])),
    edges: Object.fromEntries(edges.map((e) => [e.id, { route: e.data!.route, points: e.data!.points, from: e.sourceHandle!, to: e.targetHandle! }])),
  }), [nodes, edges]);
  const text = useMemo(() => (showText ? serialize('main', layout) : ''), [showText, layout]);

  // salvataggio raggruppato (ADR-001 D3): dopo 400 ms senza modifiche
  useEffect(() => {
    if (!nodes.length) return;
    const t = setTimeout(() => localStorage.setItem(STORE, serialize('main', layout)), 400);
    return () => clearTimeout(t);
  }, [layout, nodes.length]);

  // cambio di ancoraggio: si accetta solo se origine e destinazione restano gli stessi nodi
  const onReconnect = useCallback((old: Edge, c: Connection) => {
    if (c.source !== old.source || c.target !== old.target) return;
    setEdges((es) => es.map((e) => (e.id === old.id ? { ...e, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle } : e)));
  }, [setEdges]);

  const onEdgeDoubleClick = useCallback((ev: React.MouseEvent, edge: Edge) => {
    const p = screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
    const c = (id: string): [number, number] => { const n = getNode(id)!; return [n.position.x + (n.measured?.width ?? 0) / 2, n.position.y + (n.measured?.height ?? 0) / 2]; };
    setEdges((es) => es.map((e) => (e.id === edge.id ? { ...e, data: { ...e.data!, points: insertPoint(c(e.source), c(e.target), e.data!.points, [Math.round(p.x), Math.round(p.y)]) } } : e)));
  }, [screenToFlowPosition, getNode, setEdges]);

  const sel = edges.find((e) => e.selected);
  const patchSel = (d: Partial<RelEdgeData>) => setEdges((es) => es.map((e) => (e.id === sel!.id ? { ...e, data: { ...e.data!, ...d } } : e)));

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
        connectionMode={ConnectionMode.Loose} nodesConnectable={false} edgesReconnectable onReconnect={onReconnect}
        onEdgeDoubleClick={onEdgeDoubleClick} zoomOnDoubleClick={false} deleteKeyCode={null} minZoom={0.05} onlyRenderVisibleElements={isLarge}
      >
        <Background /><Controls /><MiniMap pannable zoomable />
        <Panel position="top-left" className="panel">
          <b>Prototipo React Flow</b> {isLarge ? '(grafo sintetico)' : '(spec/)'} · <a href={isLarge ? '?' : '?large'}>{isLarge ? 'grafo piccolo' : 'prova di carico'}</a><br />
          <small>{stats}</small><br />
          <button onClick={() => { localStorage.removeItem(STORE); load({ nodes: {}, edges: {} }); }}>Ripristina automatico</button>{' '}
          <button onClick={() => setShowText((v) => !v)}>{showText ? 'Nascondi' : 'Mostra'} visualspec.layout</button>
          {sel && (
            <div className="edge-tools">
              <b>{sel.id}</b><br />
              percorso: <button onClick={() => patchSel({ route: sel.data!.route === 'orthogonal' ? 'straight' : 'orthogonal' })}>{sel.data!.route === 'orthogonal' ? 'ortogonale → diretto' : 'diretto → ortogonale'}</button>{' '}
              <button onClick={() => patchSel({ points: [] })}>togli snodi</button><br />
              <small>doppio clic sul collegamento: aggiungi snodo · trascina uno snodo per spostarlo, doppio clic per toglierlo ·
                trascina un'estremità su un'altra maniglia dello stesso nodo per cambiare ancoraggio</small>
            </div>
          )}
          {showText && <textarea readOnly value={text} rows={14} cols={70} />}
        </Panel>
      </ReactFlow>
    </div>
  );
}
