// Prototipo JointJS: vista principale, compartimenti come porte, ELK, editing frecce, layout nel formato di ADR-001.
import { dia, shapes, linkTools, util } from '@joint/core';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api';
import small from './data/graph.json';
import large from './data/graph-large.json';

type Decision = { id: string; n: number; title: string };
type El = { id: string; kind: 'requirement' | 'adr'; title: string; attrs: Record<string, string>; decisions?: Decision[] };
type Rel = { key: string; from: string; to: string; type: string };
type Graph = { elements: El[]; relations: Rel[] };

const isLarge = new URLSearchParams(location.search).has('large');
const data = (isLarge ? large : small) as unknown as Graph;
const STORAGE = `visualspec-proto-jointjs-${isLarge ? 'large' : 'small'}`;
const stats: string[] = [];
const log = (s: string) => { stats.push(s); document.getElementById('stats')!.textContent = stats.join('\n'); };

// ---------- forme
const REQ_W = 220, REQ_H = 64, ADR_W = 280, HEAD_H = 40, ROW_H = 22;
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const prioColor: Record<string, string> = { alta: '#d9534f', media: '#f0ad4e', bassa: '#5bc0de' };
const statusOf = (v = '') => (/accett/i.test(v) ? 'accettato' : /propost|bozza/i.test(v) ? 'proposto' : /superat/i.test(v) ? 'superato' : v || '—');
const statusColor: Record<string, string> = { accettato: '#3c9d52', proposto: '#d4a017', superato: '#888' };

const RequirementShape = dia.Element.define('vs.Requirement', {
  size: { width: REQ_W, height: REQ_H },
  attrs: {
    body: { width: 'calc(w)', height: 'calc(h)', rx: 4, fill: '#fff', stroke: '#4a6fa5', strokeWidth: 1.5 },
    ident: { x: 8, y: 16, fontSize: 12, fontWeight: 'bold', fill: '#223' },
    title: { x: 8, y: 34, fontSize: 11, fill: '#333' },
    prio: { x: 8, y: 44, width: 46, height: 14, rx: 7 },
    prioText: { x: 31, y: 54, fontSize: 9, fill: '#fff', textAnchor: 'middle' },
    stat: { x: 60, y: 44, width: 64, height: 14, rx: 7 },
    statText: { x: 92, y: 54, fontSize: 9, fill: '#fff', textAnchor: 'middle' },
  },
}, {
  markup: util.svg`
    <rect @selector="body"/><text @selector="ident"/><text @selector="title"/>
    <rect @selector="prio"/><text @selector="prioText"/><rect @selector="stat"/><text @selector="statText"/>`,
});

const AdrShape = dia.Element.define('vs.Adr', {
  attrs: {
    body: { width: 'calc(w)', height: 'calc(h)', rx: 4, fill: '#fffaf0', stroke: '#a5694a', strokeWidth: 1.5 },
    ident: { x: 8, y: 16, fontSize: 12, fontWeight: 'bold', fill: '#322' },
    title: { x: 8, y: 32, fontSize: 11, fill: '#333' },
    sep: { x1: 0, y1: HEAD_H, x2: 'calc(w)', y2: HEAD_H, stroke: '#a5694a' },
  },
  ports: {
    groups: {
      // Ogni decisione è una porta larga quanto il nodo: la "riga" del compartimento.
      row: {
        position: { name: 'absolute' },
        markup: util.svg`<rect @selector="portBody"/><text @selector="portLabel"/>`,
        attrs: {
          portBody: { width: ADR_W, height: ROW_H, fill: 'transparent', stroke: '#e3d3c3', magnet: true },
          portLabel: { x: 8, y: 15, fontSize: 10, fill: '#333', pointerEvents: 'none' },
        },
      },
    },
  },
}, {
  markup: util.svg`<rect @selector="body"/><text @selector="ident"/><text @selector="title"/><line @selector="sep"/>`,
});

const namespace = { ...shapes, vs: { Requirement: RequirementShape, Adr: AdrShape } };
const graph = new dia.Graph({}, { cellNamespace: namespace });
const paperEl = document.getElementById('paper')!;
const paper = new dia.Paper({
  el: paperEl,
  model: graph,
  cellViewNamespace: namespace,
  width: 4000, height: 3000,
  gridSize: 4,
  async: false,
  frozen: true,
  background: { color: '#f7f7f9' },
  interactive: { linkMove: false, labelMove: false },
  defaultConnectionPoint: { name: 'boundary' },
  defaultRouter: { name: 'manhattan', args: { padding: 10, maxAllowedDirectionChange: 90 } },
  defaultConnector: { name: 'rounded' },
});

// ---------- costruzione del grafo
const linkStyle: Record<string, dia.Cell.Selectors> = {
  correlato: { line: { stroke: '#2b6cb0', strokeWidth: 1.5, targetMarker: { type: 'path', d: 'M 8 -4 0 0 8 4 z' } } },
  presuppone: { line: { stroke: '#7b3fa0', strokeWidth: 1.5, strokeDasharray: '6 3', targetMarker: { type: 'path', fill: 'none', d: 'M 10 -5 0 0 10 5' } } },
  citazione: { line: { stroke: '#999', strokeWidth: 1, strokeDasharray: '2 3', targetMarker: { type: 'path', d: 'M 6 -3 0 0 6 3 z' } } },
  contenimento: { line: { stroke: '#555', strokeWidth: 1, sourceMarker: { type: 'circle', r: 6, fill: '#fff', stroke: '#555' }, targetMarker: { type: 'path', d: '' } } },
};
const endOf = (ref: string): dia.Link.EndJSON => {
  const [adr, dec] = ref.split('/');
  return dec ? { id: adr, port: ref } : { id: ref };
};

function build() {
  const cells: dia.Cell[] = [];
  for (const e of data.elements) {
    if (e.kind === 'requirement') {
      const prio = (e.attrs['Priorità'] ?? '').toLowerCase();
      const st = statusOf(e.attrs['Stato']);
      cells.push(new RequirementShape({
        id: e.id,
        attrs: {
          ident: { text: e.id }, title: { text: trunc(e.title, 34) },
          prio: { fill: prioColor[prio] ?? '#aaa' }, prioText: { text: prio || '—' },
          stat: { fill: statusColor[st] ?? '#aaa' }, statText: { text: st },
        },
      }));
    } else {
      const decs = e.decisions ?? [];
      const st = statusOf(e.attrs['Stato'] ?? e.attrs['Status']);
      cells.push(new AdrShape({
        id: e.id,
        size: { width: ADR_W, height: HEAD_H + ROW_H * decs.length },
        attrs: { ident: { text: `${e.id} · ${st}` }, title: { text: trunc(e.title, 42) } },
        ports: {
          items: decs.map((d, i) => ({
            id: d.id, group: 'row',
            args: { x: 0, y: HEAD_H + i * ROW_H },
            attrs: { portLabel: { text: trunc(`D${d.n} ${d.title}`, 46) } },
          })),
        },
      }));
    }
  }
  for (const r of data.relations) {
    if (r.from.split('/')[0] === r.to.split('/')[0]) continue; // relazioni interne allo stesso ADR: omesse
    const link = new shapes.standard.Link({
      id: r.key,
      source: endOf(r.from), target: endOf(r.to),
      attrs: linkStyle[r.type] ?? linkStyle.citazione,
      labels: r.type === 'contenimento' ? [] : [{ attrs: { text: { text: r.type, fontSize: 9, fill: '#555' }, rect: { fill: '#fff', opacity: 0.85 } } }],
    });
    cells.push(link);
  }
  graph.resetCells(cells);
}

// ---------- layout: salvataggio e ripristino nel formato di ADR-001
type Saved = { nodes: Record<string, { x: number; y: number }>; edges: Record<string, any> };
const readSaved = (): Saved => {
  const txt = localStorage.getItem(STORAGE);
  const s: Saved = { nodes: {}, edges: {} };
  if (!txt) return s;
  for (const line of txt.split('\n')) {
    const m = line.match(/^%% (\S+) (node|edge) (\S+) (\{.*\})$/);
    if (!m || m[1] !== 'main') continue;
    (m[2] === 'node' ? s.nodes : s.edges)[m[3]] = JSON.parse(m[4]);
  }
  return s;
};
const round = (n: number) => Math.round(n);
function serialize(): string {
  const lines: string[] = [];
  for (const el of graph.getElements()) {
    const p = el.position();
    lines.push(`%% main node ${el.id} ${JSON.stringify({ x: round(p.x), y: round(p.y) })}`);
  }
  for (const l of graph.getLinks()) {
    if (l.get('autoRoute')) continue; // percorso derivato da ELK: si ricalcola, non si salva
    const vertices = l.vertices();
    const router = l.router() as any;
    const src = l.source() as any, tgt = l.target() as any;
    const touched = vertices.length > 0 || src.anchor || tgt.anchor || (router && router.name === 'normal');
    if (!touched) continue; // solo i collegamenti modificati dall'utente
    lines.push(`%% main edge ${l.id} ${JSON.stringify({
      route: router?.name === 'normal' ? 'straight' : 'orthogonal',
      points: vertices.map((v) => [round(v.x), round(v.y)]),
      from: src.anchor ?? null, to: tgt.anchor ?? null,
    })}`);
  }
  lines.sort();
  return ['%% visualspec:layout v1', ...lines].join('\n');
}
let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const txt = serialize();
    localStorage.setItem(STORAGE, txt);
    (document.getElementById('layout') as HTMLTextAreaElement).value = txt;
  }, 200);
}

// ---------- ELK solo per i nodi senza posizione salvata
const elk = new ELK();
async function autoLayout(saved: Saved) {
  const t0 = performance.now();
  const children: ElkNode[] = graph.getElements().map((el) => {
    const size = el.size();
    const ports = (el.getPorts() ?? []).map((p, i) => ({
      id: String(p.id), width: 1, height: ROW_H,
      layoutOptions: { 'elk.port.side': 'EAST' }, x: ADR_W, y: HEAD_H + i * ROW_H,
    }));
    return { id: String(el.id), width: size.width, height: size.height, ports,
      layoutOptions: (ports.length ? { 'elk.portConstraints': 'FIXED_POS' } : {}) as Record<string, string> };
  });
  const edges: ElkExtendedEdge[] = graph.getLinks().map((l) => {
    const s = l.source() as any, t = l.target() as any;
    return { id: String(l.id), sources: [s.port ?? s.id], targets: [t.port ?? t.id] };
  });
  const res = await elk.layout({
    id: 'root', children, edges,
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '80', 'elk.spacing.nodeNode': '30',
    },
  });
  const t1 = performance.now();
  const autoPlaced = new Set<string>();
  for (const n of res.children ?? []) {
    const el = graph.getCell(n.id) as dia.Element;
    const p = saved.nodes[n.id];
    if (!p) autoPlaced.add(n.id);
    el.position(p ? p.x : n.x ?? 0, p ? p.y : n.y ?? 0);
  }
  // Percorso calcolato da ELK, importato come snodi + ancoraggi, solo se entrambi i nodi sono stati posizionati da ELK.
  // È un percorso "derivato": non va salvato finché l'utente non lo modifica.
  const anchorFor = (end: any, pt: { x: number; y: number }) => {
    const el = graph.getCell(end.id) as dia.Element;
    const pos = el.position();
    let top = pos.y;
    if (end.port) top += HEAD_H + el.getPortIndex(end.port) * ROW_H;
    return { name: 'topLeft', args: { dx: round(pt.x - pos.x), dy: round(pt.y - top) } };
  };
  for (const e of (res.edges ?? []) as ElkExtendedEdge[]) {
    const sec = e.sections?.[0];
    const l = graph.getCell(e.id) as dia.Link;
    const s = l.source() as any, t = l.target() as any;
    if (!sec || !autoPlaced.has(s.id) || !autoPlaced.has(t.id)) continue;
    l.set({
      vertices: (sec.bendPoints ?? []).map((b) => ({ x: round(b.x), y: round(b.y) })),
      router: { name: 'normal' },
      source: { ...s, anchor: anchorFor(s, sec.startPoint), connectionPoint: { name: 'anchor' } },
      target: { ...t, anchor: anchorFor(t, sec.endPoint), connectionPoint: { name: 'anchor' } },
      autoRoute: true,
    }, { silent: false, auto: true });
  }
  log(`ELK layout: ${(t1 - t0).toFixed(0)} ms (${children.length} nodi, ${edges.length} archi)`);
}

// Spostando un nodo, i percorsi derivati da ELK dei suoi collegamenti non valgono più: tornano al router ortogonale.
function dropAutoRoutes(el: dia.Element) {
  for (const l of graph.getConnectedLinks(el)) {
    if (!l.get('autoRoute')) continue;
    const s = l.source() as any, t = l.target() as any;
    l.set({
      vertices: [], router: { name: 'manhattan', args: { padding: 10 } },
      source: { id: s.id, port: s.port }, target: { id: t.id, port: t.port }, autoRoute: false,
    }, { auto: true });
  }
}

function applySavedEdges(saved: Saved) {
  for (const [key, e] of Object.entries(saved.edges)) {
    const l = graph.getCell(key) as dia.Link | undefined;
    if (!l) continue; // voce orfana: resta nel file (ADR-001 D4), qui semplicemente ignorata
    l.vertices((e.points ?? []).map(([x, y]: number[]) => ({ x, y })));
    if (e.route === 'straight') l.router('normal');
    if (e.from) l.source({ ...(l.source() as any), anchor: e.from });
    if (e.to) l.target({ ...(l.target() as any), anchor: e.to });
  }
}

// ---------- strumenti di editing sul collegamento selezionato
let selected: dia.LinkView | null = null;
const routeBtn = document.getElementById('route') as HTMLButtonElement;
paper.on('link:pointerclick', (lv: dia.LinkView) => {
  paper.removeTools();
  selected = lv;
  routeBtn.disabled = false;
  lv.addTools(new dia.ToolsView({
    tools: [
      new linkTools.Vertices({ vertexAdding: true, vertexRemoving: true, redundancyRemoval: false }),
      new linkTools.Segments(),
      new linkTools.SourceAnchor(),
      new linkTools.TargetAnchor(),
      new linkTools.Boundary(),
    ],
  }));
});
paper.on('blank:pointerclick', () => { paper.removeTools(); selected = null; routeBtn.disabled = true; });
routeBtn.onclick = () => {
  if (!selected) return;
  const l = selected.model;
  const r = l.router() as any;
  l.set('autoRoute', false);
  l.router(r?.name === 'normal' ? 'manhattan' : 'normal');
};
// Una modifica fatta dall'utente con gli strumenti rende il percorso "suo": da quel momento si salva.
graph.on('change:vertices change:source change:target', (l: dia.Cell, _v: unknown, opt: any) => {
  if (l.isLink() && opt?.ui && !opt?.auto) l.set('autoRoute', false);
});
paper.on('element:pointerdown', (ev: dia.ElementView) => dropAutoRoutes(ev.model));
graph.on('change:position change:vertices change:source change:target change:router', scheduleSave);

document.getElementById('reset')!.onclick = async () => {
  localStorage.removeItem(STORAGE);
  location.reload();
};
document.getElementById('fit')!.onclick = () => {
  paper.setDimensions(paperEl.clientWidth, paperEl.clientHeight);
  paper.transformToFitContent({ padding: 20, maxScale: 1, useModelGeometry: true });
};

// ---------- avvio con misure
(async () => {
  const saved = readSaved();
  let t = performance.now();
  build();
  log(`Costruzione modello: ${(performance.now() - t).toFixed(0)} ms (${graph.getElements().length} elementi, ${graph.getLinks().length} collegamenti)`);
  await autoLayout(saved);
  applySavedEdges(saved);
  t = performance.now();
  paper.unfreeze();
  log(`Primo rendering: ${(performance.now() - t).toFixed(0)} ms`);
  const bb = paper.getContentBBox();
  paper.setDimensions(Math.max(bb.x + bb.width + 100, 1000), Math.max(bb.y + bb.height + 100, 800));
  (document.getElementById('layout') as HTMLTextAreaElement).value = serialize();
  (window as any).proto = { graph, paper };
})();
