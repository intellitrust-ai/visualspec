// Prototipo JointJS – LIVELLO 2: niente snodi modificabili dall'utente.
// Per ogni freccia l'utente sceglie solo il lato di aggancio delle due estremità e il percorso (ortogonale o diretto).
// Il percorso ortogonale è calcolato da @joint/router-avoid (libavoid in WebAssembly), che evita i nodi e
// ricalcola in modo incrementale solo le frecce coinvolte quando un nodo si sposta.
import { dia, shapes, util } from '@joint/core';
import { initAvoidRouter } from '@joint/router-avoid';
import wasmUrl from '../node_modules/libavoid-js/dist/libavoid.wasm?url';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api';
import small from './data/graph.json';
import large from './data/graph-large.json';

type Decision = { id: string; n: number; title: string };
type El = { id: string; kind: 'requirement' | 'adr'; title: string; attrs: Record<string, string>; decisions?: Decision[] };
type Rel = { key: string; from: string; to: string; type: string };
type Graph = { elements: El[]; relations: Rel[] };
type Side = 'auto' | 'top' | 'bottom' | 'left' | 'right';
const SIDES: Side[] = ['auto', 'top', 'bottom', 'left', 'right'];
const SIDE_LABEL: Record<Side, string> = { auto: 'automatico', top: 'alto', bottom: 'basso', left: 'sinistra', right: 'destra' };

const isLarge = new URLSearchParams(location.search).has('large');
const data = (isLarge ? large : small) as unknown as Graph;
// ?links=N limita il numero di frecce (diagnosi delle prestazioni del router)
const maxLinks = Number(new URLSearchParams(location.search).get('links') ?? 'NaN');
if (!Number.isNaN(maxLinks)) data.relations = data.relations.slice(0, maxLinks);
const STORAGE = `visualspec-proto-jointjs-l2-${isLarge ? 'large' : 'small'}`;
const stats: string[] = [];
const log = (s: string) => { stats.push(s); document.getElementById('stats')!.textContent = stats.join('\n'); };

// ---------- forme
const REQ_W = 220, REQ_H = 64, ADR_W = 280, HEAD_H = 40, ROW_H = 22;
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const prioColor: Record<string, string> = { alta: '#d9534f', media: '#f0ad4e', bassa: '#5bc0de' };
const statusOf = (v = '') => (/accett/i.test(v) ? 'accettato' : /propost|bozza/i.test(v) ? 'proposto' : /superat/i.test(v) ? 'superato' : v || '—');
const statusColor: Record<string, string> = { accettato: '#3c9d52', proposto: '#d4a017', superato: '#888' };

// Porte invisibili: una a metà di ogni lato del nodo (per il lato scelto dall'utente) e, per ogni decisione,
// una a sinistra e una a destra della sua riga. libavoid crea un "pin" per ogni porta, orientato verso il lato più vicino.
const sidePort = { position: { name: 'absolute' }, markup: util.svg`<circle @selector="dot"/>`, attrs: { dot: { r: 0 } } };
const sidePorts = (id: string, w: number, h: number, headH = h) => [
  { id: `${id}#top`, group: 'side', args: { x: w / 2, y: 0 } },
  { id: `${id}#bottom`, group: 'side', args: { x: w / 2, y: h } },
  { id: `${id}#left`, group: 'side', args: { x: 0, y: headH / 2 } },
  { id: `${id}#right`, group: 'side', args: { x: w, y: headH / 2 } },
];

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
  ports: { groups: { side: sidePort } },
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
}, {
  // Le righe del compartimento sono disegnate qui (non sono porte), le porte servono solo agli agganci.
  markup: util.svg`<rect @selector="body"/><text @selector="ident"/><text @selector="title"/><line @selector="sep"/><g @selector="rows"/>`,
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
  interactive: { linkMove: false, labelMove: false, vertexAdd: false, vertexMove: false, vertexRemove: false, arrowheadMove: false } as dia.Paper.Options['interactive'],
  defaultConnectionPoint: { name: 'boundary', args: { stroke: false } },
  defaultRouter: { name: 'normal' },
  defaultConnector: { name: 'rounded' },
});

// ---------- costruzione del grafo
const linkStyle: Record<string, dia.Cell.Selectors> = {
  correlato: { line: { stroke: '#2b6cb0', strokeWidth: 1.5, targetMarker: { type: 'path', d: 'M 8 -4 0 0 8 4 z' } } },
  presuppone: { line: { stroke: '#7b3fa0', strokeWidth: 1.5, strokeDasharray: '6 3', targetMarker: { type: 'path', fill: 'none', d: 'M 10 -5 0 0 10 5' } } },
  citazione: { line: { stroke: '#999', strokeWidth: 1, strokeDasharray: '2 3', targetMarker: { type: 'path', d: 'M 6 -3 0 0 6 3 z' } } },
  contenimento: { line: { stroke: '#555', strokeWidth: 1, sourceMarker: { type: 'circle', r: 6, fill: '#fff', stroke: '#555' }, targetMarker: { type: 'path', d: '' } } },
};

const centerOf = (ref: string) => {
  const el = graph.getCell(ref.split('/')[0]) as dia.Element;
  return el.getBBox().center();
};
// Estremità di una freccia dato l'elemento (o la decisione) e il lato scelto.
function endFor(ref: string, side: Side, otherRef: string): dia.Link.EndJSON {
  const [adr, dec] = ref.split('/');
  if (dec) {
    // Decisione: solo sinistra o destra della riga. In automatico, il lato rivolto verso l'altra estremità.
    let s = side === 'left' || side === 'right' ? side : null;
    if (!s) s = centerOf(otherRef).x < centerOf(ref).x ? 'left' : 'right';
    return { id: adr, port: `${ref}#${s}` };
  }
  return side === 'auto' ? { id: ref } : { id: ref, port: `${ref}#${side}` };
}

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
        ports: { items: sidePorts(e.id, REQ_W, REQ_H) },
      }));
    } else {
      const decs = e.decisions ?? [];
      const h = HEAD_H + ROW_H * decs.length;
      const st = statusOf(e.attrs['Stato'] ?? e.attrs['Status']);
      const adr = new AdrShape({
        id: e.id,
        size: { width: ADR_W, height: h },
        attrs: { ident: { text: `${e.id} · ${st}` }, title: { text: trunc(e.title, 42) } },
        ports: {
          groups: { side: sidePort },
          items: [
            ...sidePorts(e.id, ADR_W, h, HEAD_H),
            ...decs.flatMap((d, i) => [
              { id: `${d.id}#left`, group: 'side', args: { x: 0, y: HEAD_H + i * ROW_H + ROW_H / 2 } },
              { id: `${d.id}#right`, group: 'side', args: { x: ADR_W, y: HEAD_H + i * ROW_H + ROW_H / 2 } },
            ]),
          ],
        },
      });
      adr.set('decisions', decs);
      cells.push(adr);
    }
  }
  graph.resetCells(cells);
  // righe del compartimento
  for (const el of graph.getElements()) {
    const decs = (el.get('decisions') ?? []) as Decision[];
    if (!decs.length) continue;
    el.attr('rows', {}); // il disegno vero avviene nella vista (vedi drawRows)
  }
  const links: dia.Cell[] = [];
  for (const r of data.relations) {
    if (r.from.split('/')[0] === r.to.split('/')[0]) continue; // relazioni interne allo stesso ADR: omesse
    links.push(new shapes.standard.Link({
      id: r.key,
      rel: r,
      sides: { from: 'auto', to: 'auto' },
      straight: false,
      attrs: linkStyle[r.type] ?? linkStyle.citazione,
      labels: r.type === 'contenimento' ? [] : [{ attrs: { text: { text: r.type, fontSize: 9, fill: '#555' }, rect: { fill: '#fff', opacity: 0.85 } } }],
    }));
  }
  graph.addCells(links);
}

// Le righe del compartimento sono SVG statico dentro il nodo ADR.
function drawRows() {
  for (const el of graph.getElements()) {
    const decs = (el.get('decisions') ?? []) as Decision[];
    if (!decs.length) continue;
    const view = paper.findViewByModel(el) as dia.ElementView;
    const g = view.findNode('rows') as SVGGElement;
    g.innerHTML = decs.map((d, i) => {
      const y = HEAD_H + i * ROW_H;
      const txt = trunc(`D${d.n} ${d.title}`, 46).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return `<rect x="0" y="${y}" width="${ADR_W}" height="${ROW_H}" fill="transparent" stroke="#e3d3c3"/>` +
        `<text x="8" y="${y + 15}" font-size="10" fill="#333">${txt}</text>`;
    }).join('');
  }
}

// Applica lati e percorso di una freccia. Una freccia diretta è esclusa dal router (trackLink) e disegnata come retta.
function applyEdge(l: dia.Link) {
  const r = l.get('rel') as Rel;
  const sides = l.get('sides') as { from: Side; to: Side };
  const straight = !!l.get('straight');
  const src = endFor(r.from, sides.from, r.to), tgt = endFor(r.to, sides.to, r.from);
  if (straight) {
    const cp = { name: 'boundary' };
    l.set({ source: { ...src, connectionPoint: cp }, target: { ...tgt, connectionPoint: cp }, vertices: [] }, { manual: true });
  } else {
    l.set({ source: src, target: tgt }, { manual: true });
  }
}

// ---------- layout: salvataggio e ripristino nel formato di ADR-001 (senza snodi)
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
function serialize(): string {
  const lines: string[] = [];
  for (const el of graph.getElements()) {
    const p = el.position();
    lines.push(`%% main node ${el.id} ${JSON.stringify({ x: Math.round(p.x), y: Math.round(p.y) })}`);
  }
  for (const l of graph.getLinks()) {
    const sides = l.get('sides'), straight = !!l.get('straight');
    if (sides.from === 'auto' && sides.to === 'auto' && !straight) continue; // solo le frecce modificate dall'utente
    lines.push(`%% main edge ${l.id} ${JSON.stringify({ route: straight ? 'straight' : 'orthogonal', from: sides.from, to: sides.to })}`);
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

// ---------- ELK solo per le posizioni dei nodi senza posizione salvata (i percorsi li calcola libavoid)
const elk = new ELK();
async function autoLayout(saved: Saved) {
  const t0 = performance.now();
  const children: ElkNode[] = graph.getElements().map((el) => ({ id: String(el.id), width: el.size().width, height: el.size().height }));
  const edges: ElkExtendedEdge[] = data.relations
    .filter((r) => r.from.split('/')[0] !== r.to.split('/')[0])
    .map((r) => ({ id: r.key, sources: [r.from.split('/')[0]], targets: [r.to.split('/')[0]] }));
  const res = await elk.layout({
    id: 'root', children, edges,
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT',
      'elk.layered.spacing.nodeNodeBetweenLayers': '90', 'elk.spacing.nodeNode': '40',
    },
  });
  for (const n of res.children ?? []) {
    const p = saved.nodes[n.id];
    (graph.getCell(n.id) as dia.Element).position(p ? p.x : n.x ?? 0, p ? p.y : n.y ?? 0);
  }
  log(`ELK (solo posizioni): ${(performance.now() - t0).toFixed(0)} ms`);
}

// ---------- selezione e modifica di una freccia
let selected: dia.Link | null = null;
const editBox = document.getElementById('edit')!;
const fromSel = document.getElementById('fromSide') as HTMLSelectElement;
const toSel = document.getElementById('toSide') as HTMLSelectElement;
const routeSel = document.getElementById('route') as HTMLSelectElement;
for (const sel of [fromSel, toSel]) sel.innerHTML = SIDES.map((s) => `<option value="${s}">${SIDE_LABEL[s]}</option>`).join('');

function select(l: dia.Link | null) {
  if (selected) selected.attr('line/strokeWidth', selected.get('baseWidth'));
  selected = l;
  editBox.hidden = !l;
  if (!l) return;
  l.set('baseWidth', l.attr('line/strokeWidth'));
  l.attr('line/strokeWidth', 3.5);
  const sides = l.get('sides');
  document.getElementById('editKey')!.textContent = String(l.id);
  fromSel.value = sides.from; toSel.value = sides.to;
  routeSel.value = l.get('straight') ? 'straight' : 'orthogonal';
}
paper.on('link:pointerclick', (lv: dia.LinkView) => select(lv.model));
paper.on('blank:pointerclick', () => select(null));

// Cambiare il percorso diretto/ortogonale cambia se il router segue la freccia: la freccia si toglie e si rimette
// nel grafo, perché il router valuta trackLink all'aggiunta e alla rimozione.
function setStraight(l: dia.Link, straight: boolean) {
  if (!!l.get('straight') === straight) return applyEdge(l);
  const json = l.toJSON();
  l.remove();
  const nl = new shapes.standard.Link({ ...json, straight, vertices: [] });
  graph.addCell(nl);
  applyEdge(nl);
  select(nl);
}
fromSel.onchange = () => { if (!selected) return; selected.set('sides', { ...selected.get('sides'), from: fromSel.value }); applyEdge(selected); scheduleSave(); };
toSel.onchange = () => { if (!selected) return; selected.set('sides', { ...selected.get('sides'), to: toSel.value }); applyEdge(selected); scheduleSave(); };
routeSel.onchange = () => { if (!selected) return; setStraight(selected, routeSel.value === 'straight'); scheduleSave(); };
document.getElementById('resetEdge')!.onclick = () => {
  if (!selected) return;
  selected.set('sides', { from: 'auto', to: 'auto' });
  setStraight(selected, false);
  scheduleSave();
};

// A fine trascinamento, le estremità "automatiche" sulle righe delle decisioni scelgono di nuovo il lato rivolto
// verso l'altra estremità.
paper.on('element:pointerup', (ev: dia.ElementView) => {
  for (const l of graph.getConnectedLinks(ev.model)) applyEdge(l);
});
graph.on('change:position', scheduleSave);

// ---------- misura della fluidità durante il trascinamento
let dragFrames: number[] = [], dragging = false, lastT = 0;
const frame = (t: number) => { if (!dragging) return; if (lastT) dragFrames.push(t - lastT); lastT = t; requestAnimationFrame(frame); };
paper.on('element:pointerdown', () => { dragging = true; dragFrames = []; lastT = 0; requestAnimationFrame(frame); });
paper.on('element:pointerup', () => {
  dragging = false;
  if (dragFrames.length < 5) return;
  const s = [...dragFrames].sort((a, b) => a - b);
  log(`Trascinamento: ${s.length} fotogrammi, mediana ${s[s.length >> 1].toFixed(1)} ms, 95° perc. ${s[Math.floor(s.length * 0.95)].toFixed(1)} ms`);
});

document.getElementById('reset')!.onclick = () => { localStorage.removeItem(STORAGE); location.reload(); };
document.getElementById('fit')!.onclick = () => {
  paper.setDimensions(paperEl.clientWidth, paperEl.clientHeight);
  paper.transformToFitContent({ padding: 20, maxScale: 1, useModelGeometry: true });
};

// ---------- avvio con misure
(async () => {
  const saved = readSaved();
  let t = performance.now();
  build();
  await autoLayout(saved);
  for (const [key, e] of Object.entries(saved.edges)) {
    const l = graph.getCell(key) as dia.Link | undefined;
    if (!l) continue; // voce orfana: resta nel file (ADR-001 D4), qui ignorata
    l.set({ sides: { from: e.from ?? 'auto', to: e.to ?? 'auto' }, straight: e.route === 'straight' });
  }
  for (const l of graph.getLinks()) applyEdge(l);
  log(`Costruzione: ${(performance.now() - t).toFixed(0)} ms (${graph.getElements().length} elementi, ${graph.getLinks().length} frecce)`);

  t = performance.now();
  const router = await initAvoidRouter(graph, {
    libavoidFilePath: wasmUrl,
    shapeBufferDistance: 12,
    idealNudgingDistance: 8,
    trackLink: ({ link }) => !link.get('straight'),
  });
  const tInit = performance.now();
  let first = true;
  router.on('idle', () => {
    if (!first) return;
    first = false;
    log(`Router libavoid: caricamento ${(tInit - t).toFixed(0)} ms, primo instradamento ${(performance.now() - tInit).toFixed(0)} ms`);
    const t2 = performance.now();
    paper.unfreeze();
    drawRows();
    log(`Primo rendering: ${(performance.now() - t2).toFixed(0)} ms`);
    const bb = paper.getContentBBox();
    paper.setDimensions(Math.max(bb.x + bb.width + 100, 1000), Math.max(bb.y + bb.height + 100, 800));
  });
  router.start();
  (document.getElementById('layout') as HTMLTextAreaElement).value = serialize();
  (window as any).proto = { graph, paper, router };
})();
