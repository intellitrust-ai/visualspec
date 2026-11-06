// Prototipo maxGraph: vista principale di VisualSpec (codice da buttare).
import {
  Graph, InternalEvent, Point, ConnectionConstraint, EdgeHandlerConfig, RubberBandHandler, getDefaultPlugins,
  type Cell, type CellState, type CellStyle,
} from '@maxgraph/core';
import ELK from 'elkjs/lib/elk.bundled.js';

type Decision = { id: string; n: number; title: string };
type Element = { id: string; kind: 'requirement' | 'adr'; number: string; title: string; attrs: Record<string, string>; decisions?: Decision[] };
type Relation = { key: string; from: string; to: string; type: string };
type GraphData = { elements: Element[]; relations: Relation[] };

const LARGE = new URLSearchParams(location.search).has('large');
const STORE = `visualspec-maxgraph-${LARGE ? 'large' : 'small'}`;
const REQ_W = 200, REQ_H = 54, ADR_W = 260, HEAD = 36, ROW = 20;
const stats: string[] = [];
const t0 = performance.now();

const data: GraphData = await (await fetch(LARGE ? '/graph-large.json' : '/graph.json')).json();
const adrOf = (id: string) => id.split('/')[0];
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// --- 1. grafo e stili
EdgeHandlerConfig.virtualBendsEnabled = true; // API "experimental" in 0.25
EdgeHandlerConfig.removeBendOnShiftClickEnabled = true; // "not recommended for production use"
const container = document.getElementById('graph')!;
const graph = new Graph(container, undefined, [...getDefaultPlugins(), RubberBandHandler]);
graph.setPanning(true);
graph.setHtmlLabels(true);
graph.setConnectable(false); // niente creazione di nuove frecce
graph.setCellsDisconnectable(true);
graph.setAllowDanglingEdges(false);

graph.options.foldingEnabled = false;
InternalEvent.disableContextMenu(container);

const edgeStyles: Record<string, CellStyle> = {
  correlato: { strokeColor: '#2471a3', endArrow: 'classic', fontColor: '#2471a3' },
  presuppone: { strokeColor: '#7d3c98', dashed: true, endArrow: 'block', fontColor: '#7d3c98' },
  citazione: { strokeColor: '#909497', dashed: true, dashPattern: '2 3', endArrow: 'open', fontColor: '#707b7c' },
  contenimento: { strokeColor: '#5d6d7e', startArrow: 'oval', startFill: false, startSize: 9, endArrow: 'none' },
};
const baseEdge: CellStyle = { edgeStyle: 'orthogonalEdgeStyle', rounded: true, fontSize: 10, labelBackgroundColor: '#fafafa' };

// i decisori di ancoraggio: punti fissi sul perimetro (12 per nodo, 2 per riga di decisione)
graph.getAllConnectionConstraints = (terminal: CellState | null) => {
  if (!terminal?.cell?.isVertex()) return null;
  if (terminal.cell.getId()?.includes('/')) return [new ConnectionConstraint(new Point(0, 0.5)), new ConnectionConstraint(new Point(1, 0.5))];
  const pts: [number, number][] = [];
  for (const x of [0.25, 0.5, 0.75]) pts.push([x, 0], [x, 1]);
  for (const y of [0.25, 0.5, 0.75]) pts.push([0, y], [1, y]);
  return pts.map(([x, y]) => new ConnectionConstraint(new Point(x, y), false));
};
// un estremo si può spostare solo sullo stesso elemento (cambia l'ancoraggio, non la relazione)
const originalEnds = new Map<string, [string, string]>();
graph.getEdgeValidationError = (edge, source, target) => {
  const ends = edge && originalEnds.get(edge.getId()!);
  if (ends && (source?.getId() !== ends[0] || target?.getId() !== ends[1])) return '';
  return null;
};

const cells = new Map<string, Cell>();
const parent = graph.getDefaultParent();

function reqLabel(e: Element) {
  const p = (e.attrs['Priorità'] ?? '').toLowerCase();
  const st = (e.attrs['Stato'] ?? '').toLowerCase();
  const sc = st.includes('accett') ? 's-acc' : st.includes('propost') ? 's-pro' : 's-alt';
  return `<div class="req"><b>${e.id}</b> <span class="badge p-${p}">${esc(p)}</span><span class="badge ${sc}">${esc(st.replace(/[^\p{L} ]/gu, '').trim())}</span><br>${esc(trunc(e.title, 58))}</div>`;
}

graph.batchUpdate(() => {
  for (const e of data.elements) {
    if (e.kind === 'requirement') {
      cells.set(e.id, graph.insertVertex({
        parent, id: e.id, value: reqLabel(e), position: [0, 0], size: [REQ_W, REQ_H],
        style: { fillColor: '#fff', strokeColor: '#5d6d7e', rounded: true, arcSize: 6, whiteSpace: 'wrap', overflow: 'hidden', verticalAlign: 'top', align: 'left' },
      }));
    } else {
      const ds = e.decisions ?? [];
      const adr = graph.insertVertex({
        parent, id: e.id, value: `<b>${e.id}</b> ${esc(trunc(e.title, 40))}`, position: [0, 0], size: [ADR_W, HEAD + ds.length * ROW + 4],
        style: { shape: 'swimlane', startSize: HEAD, fillColor: '#eaf2f8', swimlaneFillColor: '#fff', strokeColor: '#2471a3', whiteSpace: 'wrap', fontSize: 11, horizontal: true },
      });
      cells.set(e.id, adr);
      ds.forEach((d, i) => cells.set(d.id, graph.insertVertex({
        parent: adr, id: d.id, value: `<b>D${d.n}</b> ${esc(trunc(d.title, 36))}`, position: [2, HEAD + i * ROW + 1], size: [ADR_W - 4, ROW - 2],
        style: { fillColor: 'none', strokeColor: '#d6eaf8', fontSize: 10, align: 'left', spacingLeft: 4, movable: false, resizable: false, editable: false },
      })));
    }
  }
  for (const r of data.relations) {
    if (adrOf(r.from) === adrOf(r.to) && r.from.startsWith('ADR')) continue; // relazioni interne all'ADR
    const s = cells.get(r.from), t = cells.get(r.to);
    if (!s || !t) continue;
    originalEnds.set(r.key, [r.from, r.to]);
    graph.insertEdge({ parent, id: r.key, value: r.type === 'contenimento' ? '' : r.type, source: s, target: t, style: { ...baseEdge, ...edgeStyles[r.type] } });
  }
});
stats.push(`modello ${(performance.now() - t0).toFixed(0)} ms`);

// --- 2. layout automatico con ELK (solo posizioni dei nodi; il percorso lo calcola maxGraph)
const elk = new ELK();
async function autoLayout(onlyMissing: Set<string> | null) {
  const t = performance.now();
  const children = data.elements.map((e) => ({
    id: e.id,
    width: e.kind === 'adr' ? ADR_W : REQ_W,
    height: cells.get(e.id)!.getGeometry()!.height,
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    ports: e.kind !== 'adr' ? [
      { id: `${e.id}#W`, x: 0, y: REQ_H / 2, width: 1, height: 1 },
      { id: `${e.id}#E`, x: REQ_W, y: REQ_H / 2, width: 1, height: 1 },
    ] : [
      { id: `${e.id}#W`, x: 0, y: HEAD / 2, width: 1, height: 1 },
      { id: `${e.id}#E`, x: ADR_W, y: HEAD / 2, width: 1, height: 1 },
    ].concat((e.decisions ?? []).flatMap((d, i) => [
      { id: `${d.id}#W`, x: 0, y: HEAD + i * ROW + ROW / 2, width: 1, height: 1 },
      { id: `${d.id}#E`, x: ADR_W, y: HEAD + i * ROW + ROW / 2, width: 1, height: 1 },
    ])),
  }));
  const edges = data.relations.filter((r) => !(adrOf(r.from) === adrOf(r.to) && r.from.startsWith('ADR')))
    .map((r) => ({ id: r.key, sources: [`${r.from}#E`], targets: [`${r.to}#W`] }));
  const res = await elk.layout({
    id: 'root', children, edges,
    layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL', 'elk.spacing.nodeNode': '30', 'elk.layered.spacing.nodeNodeBetweenLayers': '80' },
  });
  const tElk = performance.now() - t;
  graph.batchUpdate(() => {
    for (const n of res.children ?? []) {
      if (onlyMissing && !onlyMissing.has(n.id)) continue;
      const c = cells.get(n.id)!, g = c.getGeometry()!.clone();
      g.x = n.x ?? 0; g.y = n.y ?? 0;
      graph.getDataModel().setGeometry(c, g);
    }
    // percorsi di ELK come snodi: il routing ortogonale di maxGraph non evita i nodi
    const pos = new Map((res.children ?? []).map((n) => [n.id, n]));
    const bounds = (id: string) => {
      const top = pos.get(adrOf(id))!, own = cells.get(id)!.getGeometry()!;
      return id.includes('/') ? { x: top.x! + own.x, y: top.y! + own.y, w: own.width, h: own.height } : { x: top.x!, y: top.y!, w: own.width, h: own.height };
    };
    const rel = (p: { x: number; y: number }, b: ReturnType<typeof bounds>) =>
      [Math.min(1, Math.max(0, (p.x - b.x) / b.w)), Math.min(1, Math.max(0, (p.y - b.y) / b.h))];
    for (const e of (res.edges ?? []) as import("elkjs").ElkExtendedEdge[]) {
      const r = data.relations.find((x) => x.key === e.id)!;
      if (onlyMissing && !(onlyMissing.has(adrOf(r.from)) || onlyMissing.has(adrOf(r.to)))) continue;
      const s = e.sections?.[0]; if (!s) continue;
      const c = graph.getDataModel().getCell(e.id)!, g = c.getGeometry()!.clone();
      g.points = (s.bendPoints ?? []).map((p) => new Point(p.x, p.y));
      graph.getDataModel().setGeometry(c, g);
      const [ex, ey] = rel(s.startPoint, bounds(r.from)), [nx, ny] = rel(s.endPoint, bounds(r.to));
      graph.getDataModel().setStyle(c, { ...c.getStyle(), edgeStyle: undefined, exitX: ex, exitY: ey, exitPerimeter: false, entryX: nx, entryY: ny, entryPerimeter: false });
    }
  });
  return tElk;
}

// --- 4. persistenza nel formato di ADR-001
const ri = (v: number) => Math.round(v);
function serialize(): string {
  const lines: string[] = [];
  for (const e of data.elements) {
    const g = cells.get(e.id)!.getGeometry()!;
    lines.push(`%% main node ${e.id} ${JSON.stringify({ x: ri(g.x), y: ri(g.y) })}`);
  }
  for (const [key] of originalEnds) {
    const edge = graph.getDataModel().getCell(key)!;
    const st = edge.getStyle();
    const pts = (edge.getGeometry()?.points ?? []).map((p) => [ri(p.x), ri(p.y)]);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const anchor = (x?: number, y?: number) => (x === undefined || y === undefined ? null : [r2(x), r2(y)]);
    const from = anchor(st.exitX, st.exitY), to = anchor(st.entryX, st.entryY);
    const route = st.edgeStyle === 'orthogonalEdgeStyle' ? 'orthogonal' : 'straight';
    if (pts.length === 0 && !from && !to && route === 'orthogonal') continue; // nessuna modifica dell'utente
    lines.push(`%% main edge ${key} ${JSON.stringify({ route, points: pts, from, to })}`);
  }
  return ['%% visualspec:layout v1', ...lines.sort()].join('\n');
}
function restore(text: string): Set<string> {
  const placed = new Set<string>();
  graph.batchUpdate(() => {
    for (const line of text.split('\n')) {
      const m = line.match(/^%% main (node|edge) (\S+) (\{.*\})$/);
      if (!m) continue;
      const v = JSON.parse(m[3]);
      const c = graph.getDataModel().getCell(m[2]);
      if (!c) continue; // voce orfana: la si conserverebbe (qui la si ignora)
      if (m[1] === 'node') {
        const g = c.getGeometry()!.clone(); g.x = v.x; g.y = v.y; graph.getDataModel().setGeometry(c, g); placed.add(m[2]);
      } else {
        const g = c.getGeometry()!.clone(); g.points = v.points.map(([x, y]: number[]) => new Point(x, y));
        graph.getDataModel().setGeometry(c, g);
        const st: CellStyle = { ...c.getStyle(), edgeStyle: v.route === 'orthogonal' ? 'orthogonalEdgeStyle' : undefined,
          exitX: v.from?.[0], exitY: v.from?.[1], entryX: v.to?.[0], entryY: v.to?.[1], exitPerimeter: v.from ? false : undefined, entryPerimeter: v.to ? false : undefined };
        graph.getDataModel().setStyle(c, st);
      }
    }
  });
  return placed;
}

const ta = document.getElementById('layout') as HTMLTextAreaElement;
let saveTimer = 0;
const save = () => { clearTimeout(saveTimer); saveTimer = window.setTimeout(() => { const s = serialize(); localStorage.setItem(STORE, s); ta.value = s; }, 200); };

// --- avvio: layout salvato, poi ELK per i nodi senza posizione
const saved = localStorage.getItem(STORE);
const placed = saved ? restore(saved) : new Set<string>();
const missing = new Set(data.elements.map((e) => e.id).filter((id) => !placed.has(id)));
const tElk = missing.size ? await autoLayout(missing) : 0;
const tRender0 = performance.now();
graph.view.revalidate();
await new Promise((r) => requestAnimationFrame(() => r(null)));
stats.push(`ELK ${tElk.toFixed(0)} ms (${missing.size} nodi)`, `rendering ${(performance.now() - tRender0).toFixed(0)} ms`,
  `totale ${(performance.now() - t0).toFixed(0)} ms`, `${data.elements.length} elementi, ${originalEnds.size} frecce`);
document.getElementById('stats')!.textContent = stats.join(' · ');
console.log('[proto-maxgraph]', stats.join(' · '));
ta.value = serialize(); localStorage.setItem(STORE, ta.value);
graph.getDataModel().addListener(InternalEvent.CHANGE, save);

// --- 3. comandi
document.getElementById('reset')!.onclick = async () => {
  localStorage.removeItem(STORE);
  graph.batchUpdate(() => {
    for (const key of originalEnds.keys()) {
      const c = graph.getDataModel().getCell(key)!;
      const g = c.getGeometry()!.clone(); g.points = []; graph.getDataModel().setGeometry(c, g);
      const r = data.relations.find((x) => x.key === key)!;
      graph.getDataModel().setStyle(c, { ...baseEdge, ...edgeStyles[r.type] });
    }
  });
  await autoLayout(null);
};
document.getElementById('route')!.onclick = () => {
  const e = graph.getSelectionCell();
  if (!e?.isEdge()) return;
  const st = e.getStyle();
  graph.getDataModel().setStyle(e, { ...st, edgeStyle: st.edgeStyle === 'orthogonalEdgeStyle' ? undefined : 'orthogonalEdgeStyle' });
  graph.clearSelection(); graph.setSelectionCell(e); // ricrea il gestore adatto al nuovo percorso
};
document.getElementById('copy')!.onclick = () => navigator.clipboard.writeText(ta.value);
(window as any).graph = graph;
