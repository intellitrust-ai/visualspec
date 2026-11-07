// Prototipo: stessa vista in due notazioni (semplice e SysML), per decidere come disegnare nodi e collegamenti.
// Proiezione secondo model.md, sezione 5: viste requirements, ADR-NNN, all; nodi esterni; collegamenti uniti.
import { dia, shapes } from '@joint/core';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api';
import raw from './data/graph.json';

type Decision = { id: string; n: number; title: string };
type El = { id: string; kind: 'requirement' | 'adr'; title: string; attrs: Record<string, string>; decisions?: Decision[]; parent?: string };
type Rel = { key: string; from: string; to: string; type: string };
const data = raw as unknown as { elements: El[]; relations: Rel[] };

// ---------- parametri
const q = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  view: $<HTMLSelectElement>('view'), notation: $<HTMLSelectElement>('notation'),
  cit: $<HTMLInputElement>('cit'), sat: $<HTMLInputElement>('sat'),
  showReq: $<HTMLInputElement>('showReq'), showAdr: $<HTMLInputElement>('showAdr'), fit: $<HTMLInputElement>('fit'),
};
const adrs = data.elements.filter((e) => e.kind === 'adr');
for (const [v, label] of [['requirements', 'Documento dei requisiti'], ...adrs.map((a) => [a.id, `${a.id} ${a.title}`]), ['all', "Vista d'insieme"]]) {
  ui.view.add(new Option(label.length > 60 ? label.slice(0, 59) + '…' : label, v));
}
ui.view.value = q.get('view') ?? 'ADR-004';
ui.notation.value = q.get('n') ?? 'plain';
ui.cit.checked = q.get('cit') !== '0';
ui.sat.checked = q.get('sat') === '1';

// ---------- indici
type Item = { id: string; kind: 'requirement' | 'adr' | 'decision'; title: string; attrs: Record<string, string>; adr?: string; n?: number; count?: number };
const items = new Map<string, Item>();
for (const e of data.elements) {
  items.set(e.id, { id: e.id, kind: e.kind, title: e.title, attrs: e.attrs, count: e.decisions?.length });
  for (const d of e.decisions ?? []) items.set(d.id, { id: d.id, kind: 'decision', title: d.title, attrs: {}, adr: e.id, n: d.n });
}
const adrOf = (id: string) => id.split('/')[0];
const isReq = (id: string) => id.startsWith('Req-');

// ---------- proiezione
type VNode = { id: string; item: Item; external: boolean };
type VLink = { key: string; from: string; to: string; type: string; count: number; decs: Set<string> };

function project(view: string, showReq: boolean, showAdr: boolean, citations: boolean) {
  const nodes = new Map<string, VNode>();
  const links = new Map<string, VLink>();
  const add = (id: string, external: boolean) => {
    if (!nodes.has(id)) nodes.set(id, { id, item: items.get(id)!, external });
    else if (!external) nodes.get(id)!.external = false;
  };
  const internal = (id: string) =>
    view === 'all' ? (isReq(id) ? showReq : showAdr) : view === 'requirements' ? isReq(id) : adrOf(id) === view;
  // nodo che rappresenta un estremo nella vista, e decisione "assorbita" dal nodo del suo ADR
  const nodeFor = (id: string): { node: string; dec?: string } | null => {
    if (internal(id)) {
      if (view === 'all' && id.includes('/')) return { node: adrOf(id), dec: id.split('/')[1] };
      return { node: id };
    }
    if (view === 'all') return null;
    if (isReq(id)) return { node: id };
    return id.includes('/') ? { node: adrOf(id), dec: id.split('/')[1] } : { node: id };
  };
  const link = (from: string, type: string, to: string, dec?: string) => {
    const key = `${from}>${type}>${to}`;
    const l = links.get(key) ?? { key, from, to, type, count: 0, decs: new Set<string>() };
    l.count++;
    if (dec) l.decs.add(dec);
    links.set(key, l);
  };

  for (const it of items.values()) {
    if (it.kind === 'decision' ? view === adrOf(it.id) : internal(it.id)) add(it.id, false);
  }
  if (view.startsWith('ADR-')) for (const it of items.values()) if (it.adr === view) link(view, 'contenimento', it.id);

  for (const r of data.relations) {
    if (!citations && r.type === 'citazione') continue;
    if (!internal(r.from) && !internal(r.to)) continue;
    if (r.type === 'contenimento' && !(internal(r.from) && internal(r.to))) continue;
    const a = nodeFor(r.from), b = nodeFor(r.to);
    if (!a || !b || a.node === b.node) continue;
    add(a.node, !internal(r.from)); add(b.node, !internal(r.to));
    link(a.node, r.type, b.node, a.dec ?? b.dec);
  }
  // una relazione tipizzata nasconde la citazione tra gli stessi due nodi (Requisito 9.2)
  const typed = new Set([...links.values()].filter((l) => l.type !== 'citazione').map((l) => [l.from, l.to].sort().join('|')));
  for (const [k, l] of links) if (l.type === 'citazione' && typed.has([l.from, l.to].sort().join('|'))) links.delete(k);
  return { nodes: [...nodes.values()], links: [...links.values()] };
}

// ---------- testo
const FONT = 'system-ui, sans-serif';
const ctx = document.createElement('canvas').getContext('2d')!;
const measure = (s: string, size: number, weight = 'normal') => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(s).width; };
function wrap(s: string, width: number, size: number, weight = 'normal', maxLines = 3): string[] {
  const words = s.split(/\s+/); const lines: string[] = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (measure(t, size, weight) <= width || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + ' …'; }
  return lines;
}

// ---------- stato (format.md, sezione 2.4)
const statusOf = (v = '') =>
  /accett|accepted|decis/i.test(v) ? 'accettato' : /propost|proposed|bozza|draft/i.test(v) ? 'proposto' : /implement/i.test(v) ? 'implementato'
  : /rifiut/i.test(v) ? 'rifiutato' : /deprec/i.test(v) ? 'deprecato' : /superat|supersed/i.test(v) ? 'superato' : '';
const statusColor: Record<string, string> = { accettato: '#2f8f46', proposto: '#c99400', implementato: '#1f7a8c', rifiutato: '#c0392b', deprecato: '#888', superato: '#555' };
const statusIcon: Record<string, string> = { accettato: '✅', proposto: '🟡', implementato: '🟢', rifiutato: '❌', deprecato: '⚪', superato: '⛔' };
const prioColor: Record<string, string> = { alta: '#c0392b', media: '#d68910', bassa: '#5d8aa8' };

// ---------- forme: ogni nodo è una lista di primitive calcolate qui
type Prim =
  | { t: 'text'; x: number; y: number; s: string; size: number; weight?: string; fill?: string; anchor?: string; italic?: boolean }
  | { t: 'line'; y: number }
  | { t: 'chip'; x: number; y: number; w: number; s: string; fill: string; right?: boolean };
type Shape = { w: number; h: number; prims: Prim[]; body: Record<string, unknown> };

const GRAY = '#9aa0a6';
function plainShape(n: VNode): Shape {
  const it = n.item, ext = n.external, P = 10, W = it.kind === 'adr' ? 260 : 230;
  const prims: Prim[] = []; let y = P + 12;
  const ink = ext ? GRAY : '#1d2330';
  if (it.kind === 'decision') {
    prims.push({ t: 'chip', x: P, y: y - 11, w: 28, s: `D${it.n}`, fill: ext ? GRAY : '#8a5a2b' });
    const lines = wrap(it.title, W - P * 2 - 36, 12, 'normal', 3);
    lines.forEach((l, i) => prims.push({ t: 'text', x: P + 36, y: y + i * 15, s: l, size: 12, fill: ink }));
    y += (lines.length - 1) * 15;
  } else {
    prims.push({ t: 'text', x: P, y, s: it.id, size: 12, weight: 'bold', fill: ink });
    const st = statusOf(it.attrs['Stato'] ?? it.attrs['Status']);
    if (st && !ext) prims.push({ t: 'chip', x: W - P, y: y - 11, w: measure(st, 10) + 14, s: st, fill: statusColor[st], right: true });
    y += 16;
    const lines = wrap(it.title, W - P * 2, 12, 'normal', ext ? 2 : 3);
    lines.forEach((l, i) => prims.push({ t: 'text', x: P, y: y + i * 15, s: l, size: 12, fill: ink }));
    y += (lines.length - 1) * 15;
    if (!ext) {
      y += 8;
      if (it.kind === 'requirement') {
        const p = (it.attrs['Priorità'] ?? '').toLowerCase();
        if (p) prims.push({ t: 'chip', x: P, y, w: measure(`priorità ${p}`, 10) + 14, s: `priorità ${p}`, fill: prioColor[p] ?? GRAY });
      } else {
        prims.push({ t: 'text', x: P, y: y + 11, s: `${it.count ?? 0} decisioni`, size: 11, fill: '#555' });
      }
      y += 16;
    }
  }
  const stroke = ext ? '#c4c8cc' : it.kind === 'requirement' ? '#4a6fa5' : '#a5694a';
  const fill = ext ? '#f3f4f5' : it.kind === 'requirement' ? '#f4f8fd' : it.kind === 'adr' ? '#fdf7f1' : '#fffdf9';
  return { w: W, h: y + P, prims, body: { rx: 8, fill, stroke, strokeWidth: ext ? 1 : 1.5, strokeDasharray: ext ? '4 3' : 'none' } };
}

function sysmlShape(n: VNode): Shape {
  const it = n.item, ext = n.external, P = 10, W = it.kind === 'adr' ? 260 : 240;
  const prims: Prim[] = []; let y = P + 10;
  const ink = ext ? GRAY : '#111';
  const stereo = it.kind === 'requirement' ? '«requirement»' : it.kind === 'adr' ? '«adr»' : '«decision»';
  prims.push({ t: 'text', x: W / 2, y, s: stereo, size: 11, anchor: 'middle', fill: ink, italic: true });
  y += 16;
  const name = it.kind === 'decision' ? `D${it.n} ${it.title}` : it.title;
  const lines = wrap(name, W - P * 2, 12, 'bold', ext ? 2 : 3);
  lines.forEach((l, i) => prims.push({ t: 'text', x: W / 2, y: y + i * 15, s: l, size: 12, weight: 'bold', anchor: 'middle', fill: ink }));
  y += (lines.length - 1) * 15 + 9;
  prims.push({ t: 'line', y });
  y += 15;
  const rows: string[] = [`id = ${it.id}`];
  if (!ext && it.kind !== 'decision') {
    const st = statusOf(it.attrs['Stato'] ?? it.attrs['Status']);
    if (it.kind === 'requirement' && it.attrs['Priorità']) rows.push(`priorità = ${it.attrs['Priorità'].toLowerCase()}`);
    if (st) rows.push(`stato = ${statusIcon[st]} ${st}`);
    if (it.kind === 'adr') rows.push(`decisioni = ${it.count ?? 0}`);
  }
  rows.forEach((r, i) => prims.push({ t: 'text', x: P, y: y + i * 15, s: r, size: 11, fill: ext ? GRAY : '#333' }));
  y += (rows.length - 1) * 15;
  return { w: W, h: y + P, prims, body: { rx: 0, fill: ext ? '#f5f5f5' : '#fff', stroke: ext ? '#bbb' : '#222', strokeWidth: 1, strokeDasharray: ext ? '4 3' : 'none' } };
}

function toCell(n: VNode, s: Shape) {
  const markup: dia.MarkupJSON = [{ tagName: 'rect', selector: 'body' }];
  const attrs: Record<string, Record<string, unknown>> = { body: { width: s.w, height: s.h, ...s.body, cursor: n.external ? 'pointer' : 'move' } };
  s.prims.forEach((p, i) => {
    if (p.t === 'text') {
      markup.push({ tagName: 'text', selector: `p${i}` });
      attrs[`p${i}`] = { x: p.x, y: p.y, text: p.s, fontSize: p.size, fontWeight: p.weight ?? 'normal', fontStyle: p.italic ? 'italic' : 'normal',
        fill: p.fill ?? '#222', textAnchor: p.anchor ?? 'start', fontFamily: FONT, pointerEvents: 'none' };
    } else if (p.t === 'line') {
      markup.push({ tagName: 'line', selector: `p${i}` });
      attrs[`p${i}`] = { x1: 0, y1: p.y, x2: s.w, y2: p.y, stroke: (s.body.stroke as string) ?? '#222', strokeWidth: 1 };
    } else {
      const x = p.right ? p.x - p.w : p.x;
      markup.push({ tagName: 'rect', selector: `p${i}` }, { tagName: 'text', selector: `p${i}t` });
      attrs[`p${i}`] = { x, y: p.y, width: p.w, height: 15, rx: 7.5, fill: p.fill };
      attrs[`p${i}t`] = { x: x + p.w / 2, y: p.y + 11, text: p.s, fontSize: 10, fill: '#fff', textAnchor: 'middle', fontFamily: FONT, pointerEvents: 'none' };
    }
  });
  return new dia.Element({ id: n.id, type: 'vs.Box', size: { width: s.w, height: s.h }, markup, attrs });
}

// ---------- collegamenti
const ARROW = { type: 'path', d: 'M 9 -4.5 0 0 9 4.5 z' };
const OPEN = { type: 'path', fill: 'none', 'stroke-width': 1.2, d: 'M 11 -5.5 0 0 11 5.5' };
const CROSSHAIR = { type: 'path', fill: '#fff', 'stroke-width': 1.2, d: 'M 0 0 a 6 6 0 1 0 12 0 a 6 6 0 1 0 -12 0 M 6 -6 L 6 6 M 0 0 L 12 0' };
const plainType: Record<string, { color: string; dash?: string; label?: string }> = {
  correlato: { color: '#2b6cb0', label: 'correlato' },
  soddisfa: { color: '#2f8f46', label: 'soddisfa' },
  presuppone: { color: '#7b3fa0', label: 'presuppone' },
  sostituisce: { color: '#555', label: 'sostituisce' },
  citazione: { color: '#a8adb3', dash: '2 3' },
  contenimento: { color: '#8a8f96' },
};
const sysmlStereo: Record<string, string> = { correlato: '«trace»', soddisfa: '«satisfy»', presuppone: '«presuppone»', sostituisce: '«sostituisce»' };

function linkCell(l: VLink, sysml: boolean, satisfy: boolean) {
  let type = l.type;
  if (satisfy && type === 'correlato' && !isReq(l.from) && isReq(l.to)) type = 'soddisfa';
  const extra = [l.decs.size ? [...l.decs].sort((a, b) => +a.slice(1) - +b.slice(1)).join(', ') : '', !l.decs.size && l.count > 1 ? `×${l.count}` : ''].filter(Boolean).join(' ');
  let line: Record<string, unknown>, text = '';
  if (type === 'contenimento') {
    line = sysml ? { stroke: '#222', strokeWidth: 1, sourceMarker: CROSSHAIR, targetMarker: { type: 'path', d: '' } }
                 : { stroke: plainType.contenimento.color, strokeWidth: 1.2, targetMarker: { type: 'path', d: '' } };
  } else if (sysml) {
    const cit = type === 'citazione';
    line = { stroke: cit ? '#b0b0b0' : '#222', strokeWidth: 1, strokeDasharray: cit ? '2 3' : '6 4', targetMarker: OPEN };
    text = [sysmlStereo[type] ?? (cit ? '' : `«${type}»`), extra].filter(Boolean).join(' ');
  } else {
    const st = plainType[type] ?? { color: '#555', label: type };
    line = { stroke: st.color, strokeWidth: type === 'citazione' ? 1 : 1.6, strokeDasharray: st.dash ?? 'none', targetMarker: { ...ARROW, fill: st.color, stroke: st.color } };
    text = [st.label ?? '', extra].filter(Boolean).join(' ');
  }
  return new shapes.standard.Link({
    id: l.key, source: { id: l.from }, target: { id: l.to },
    attrs: { line },
    labels: text ? [{ attrs: {
      text: { text, fontSize: 10, fill: sysml ? '#222' : '#444', fontFamily: FONT, fontStyle: 'normal' },
      rect: { fill: '#fff', opacity: 0.9 },
    } }] : [],
  });
}

// ---------- paper
const graph = new dia.Graph({}, { cellNamespace: shapes });
const paper = new dia.Paper({
  el: $('paper'), model: graph, cellViewNamespace: shapes,
  width: 3000, height: 2000, gridSize: 1, async: false, frozen: true,
  background: { color: '#fff' },
  interactive: { linkMove: false, labelMove: false },
  defaultConnectionPoint: { name: 'boundary', args: { stroke: false } },
  defaultConnector: { name: 'rounded', args: { radius: 6 } },
});
const elk = new ELK();

async function render() {
  const view = ui.view.value, sysml = ui.notation.value === 'sysml';
  $('allOpts').style.display = view === 'all' ? '' : 'none';
  $('satLabel').style.display = sysml ? '' : 'none';
  $('title').textContent = sysml ? 'Notazione SysML' : 'Notazione semplice';
  const { nodes, links } = project(view, ui.showReq.checked, ui.showAdr.checked, ui.cit.checked);
  const shapesById = new Map(nodes.map((n) => [n.id, sysml ? sysmlShape(n) : plainShape(n)]));
  const layout = await elk.layout({
    id: 'root',
    layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': view.startsWith('ADR-') ? 'RIGHT' : 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL', 'elk.spacing.nodeNode': '30', 'elk.layered.spacing.nodeNodeBetweenLayers': '70',
      'elk.layered.spacing.edgeNodeBetweenLayers': '20', 'elk.spacing.edgeEdge': '12' },
    children: nodes.map((n) => ({ id: n.id, width: shapesById.get(n.id)!.w, height: shapesById.get(n.id)!.h })),
    edges: links.map((l) => ({ id: l.key, sources: [l.from], targets: [l.to] })),
  } as ElkNode);
  const pos = new Map((layout.children ?? []).map((c) => [c.id, c]));
  const route = new Map(((layout.edges ?? []) as ElkExtendedEdge[]).map((e) => [e.id, e.sections?.[0]?.bendPoints ?? []]));
  const cells: dia.Cell[] = nodes.map((n) => toCell(n, shapesById.get(n.id)!).position(pos.get(n.id)!.x! + 20, pos.get(n.id)!.y! + 20));
  for (const l of links) cells.push(linkCell(l, sysml, ui.sat.checked).vertices(route.get(l.key)!.map((p) => ({ x: p.x + 20, y: p.y + 20 }))));
  paper.freeze();
  graph.resetCells(cells);
  paper.unfreeze();
  fit();
  const u = new URL(location.href); u.searchParams.set('view', view); u.searchParams.set('n', ui.notation.value); u.searchParams.set('cit', ui.cit.checked ? '1' : '0');
  history.replaceState(null, '', u);
}

function fit() {
  const bb = graph.getBBox(); if (!bb) return;
  const box = $('wrap');
  if (ui.fit.checked) {
    const W = box.clientWidth, H = box.clientHeight;
    const k = Math.min(1, (W - 40) / bb.width, (H - 40) / bb.height);
    paper.setDimensions(W, H);
    paper.scale(k);
    paper.translate((W - bb.width * k) / 2 - bb.x * k, 20 - bb.y * k);
  } else {
    paper.scale(1); paper.translate(0, 0);
    paper.setDimensions(bb.x + bb.width + 60, bb.y + bb.height + 60);
  }
}
addEventListener('resize', fit);

// clic su un nodo esterno: si apre la vista del suo documento (Requisito 4)
paper.on('element:pointerclick', (v: dia.ElementView) => {
  const id = String(v.model.id);
  const target = isReq(id) ? 'requirements' : adrOf(id);
  const ext = view() !== 'all' && (isReq(id) ? view() !== 'requirements' : adrOf(id) !== view());
  if (ext || view() === 'all') { ui.view.value = target; render(); }
});
const view = () => ui.view.value;
// spostando un nodo le frecce perdono gli snodi calcolati da ELK
graph.on('change:position', (el: dia.Element) => {
  for (const l of graph.getConnectedLinks(el)) l.vertices([]);
});
for (const c of [ui.view, ui.notation, ui.cit, ui.sat, ui.showReq, ui.showAdr]) c.addEventListener('change', render);
ui.fit.addEventListener('change', fit);
render();
