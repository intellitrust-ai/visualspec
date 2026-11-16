import type {
  LinkRoute,
  LinkShape,
  NodePosition,
  ViewId,
  ViewLayout,
  Warning,
} from '@visualspec/protocol';

/**
 * Il file `visualspec.layout` (ADR-001): lettura tollerante, scrittura deterministica e modifiche. Funzioni pure: il
 * server legge e scrive il file sul disco.
 */

/** Le voci di una vista. */
export interface ViewEntries {
  nodes: Map<string, NodePosition>;
  links: Map<string, LinkShape>;
}

export interface LayoutFile {
  /** Percorso del file, relativo alla cartella del progetto. */
  path: string;
  views: Map<ViewId, ViewEntries>;
  /** Righe da conservare così come sono, in fondo al file: non interpretabili, o che non iniziano con `%%` (ADR-001 D3). */
  kept: string[];
  warnings: Warning[];
}

export const LAYOUT_HEADER = '%% visualspec:layout v1';

const HEADER = /^%%\s*visualspec:layout\b/;
const ENTRY = /^%%\s+(\S+)\s+(node|edge)\s+(\S+)\s+(\{.*\})\s*$/;
const ANCHOR = /^(left|right|top|bottom)(?: (0(?:\.\d+)?|1(?:\.0+)?))?$/;
const ROUTES: readonly LinkRoute[] = ['straight', 'orthogonal'];
/** Limiti per i valori che arrivano dal file o dal client: coordinate assurde vengono rifiutate. */
const MAX_COORD = 1e7;
const MAX_POINTS = 500;
const MAX_KEY = 400;

/** Un file vuoto, come quando `visualspec.layout` non esiste. */
export function emptyLayout(path: string): LayoutFile {
  return { path, views: new Map(), kept: [], warnings: [] };
}

/** Legge il file (ADR-001 D2 e D4). Non lancia mai eccezioni: le righe non valide restano e diventano avvisi. */
export function parseLayout(text: string, path: string): LayoutFile {
  const file = emptyLayout(path);
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    if (!line.trim()) return;
    if (!line.startsWith('%%')) {
      file.kept.push(line);
      return;
    }
    if (HEADER.test(line)) return;
    const entry = parseEntry(line);
    if (!entry) {
      file.kept.push(line);
      file.warnings.push({ kind: 'layout-riga-non-valida', params: {}, path, line: i + 1 });
      return;
    }
    const v = entriesOf(file, entry.view);
    const map: Map<string, unknown> = entry.type === 'node' ? v.nodes : v.links;
    if (map.has(entry.key)) {
      file.warnings.push({
        kind: 'layout-voce-duplicata',
        params: { view: entry.view, key: entry.key },
        path,
        line: i + 1,
      });
      return;
    }
    map.set(entry.key, entry.value);
  });
  return file;
}

type Entry =
  | { view: string; type: 'node'; key: string; value: NodePosition }
  | { view: string; type: 'edge'; key: string; value: LinkShape };

function parseEntry(line: string): Entry | undefined {
  const m = ENTRY.exec(line);
  if (!m) return undefined;
  const [, view, type, key, json] = m as unknown as [string, string, string, string, string];
  if (key.length > MAX_KEY || view.length > MAX_KEY) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (type === 'node') {
    const value = nodePosition(data);
    return value && { view, type, key, value };
  }
  if (!isLinkKey(key)) return undefined;
  const value = linkShape(data);
  return value && { view, type: 'edge', key, value };
}

/** `origine>tipo>destinazione`, con tre parti non vuote. */
const isLinkKey = (key: string) => {
  const parts = key.split('>');
  return parts.length === 3 && parts.every((p) => p.length > 0);
};

const isCoord = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORD;

/** Una posizione valida, con le coordinate arrotondate; `undefined` se non lo è. */
export function nodePosition(data: unknown): NodePosition | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const { x, y } = data as Record<string, unknown>;
  return isCoord(x) && isCoord(y) ? { x: Math.round(x), y: Math.round(y) } : undefined;
}

/** Una forma di collegamento valida e normalizzata (ADR-001 D2 e D3); `undefined` se non lo è. */
export function linkShape(data: unknown): LinkShape | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const { route, points, from, to } = data as Record<string, unknown>;
  const shape: LinkShape = {};
  if (route !== undefined) {
    if (!ROUTES.includes(route as LinkRoute)) return undefined;
    shape.route = route as LinkRoute;
  }
  if (points !== undefined) {
    if (!Array.isArray(points) || points.length > MAX_POINTS) return undefined;
    const list: [number, number][] = [];
    for (const p of points as unknown[]) {
      if (!Array.isArray(p) || p.length !== 2 || !isCoord(p[0]) || !isCoord(p[1])) return undefined;
      list.push([Math.round(p[0]), Math.round(p[1])]);
    }
    if (list.length) shape.points = list;
  }
  for (const [name, value] of [
    ['from', from],
    ['to', to],
  ] as const) {
    if (value === undefined) continue;
    const anchor = normalizeAnchor(value);
    if (anchor === undefined) return undefined;
    shape[name] = anchor;
  }
  return shape;
}

/**
 * Un ancoraggio valido nella forma scritta nel file: il lato, seguito dalla posizione con al più due decimali se non
 * è il centro (ADR-001 D2 e D3).
 */
export function normalizeAnchor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const m = ANCHOR.exec(value);
  if (!m) return undefined;
  const side = m[1]!;
  if (m[2] === undefined) return side;
  const at = Math.round(Number(m[2]) * 100) / 100;
  return at === 0.5 ? side : `${side} ${at}`;
}

function entriesOf(file: LayoutFile, view: ViewId): ViewEntries {
  let v = file.views.get(view);
  if (!v) file.views.set(view, (v = { nodes: new Map(), links: new Map() }));
  return v;
}

/**
 * Confronto deterministico, uguale su ogni macchina: i numeri come numeri (`Req-2` prima di `Req-10`), senza
 * distinguere maiuscole e minuscole, e a parità il confronto esatto (ADR-001 D3).
 */
export function naturalCompare(a: string, b: string): number {
  const pa = a.toLowerCase().match(/\d+|\D+/g) ?? [];
  const pb = b.toLowerCase().match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const x = pa[i]!;
    const y = pb[i]!;
    if (x === y) continue;
    const nx = /^\d/.test(x);
    const ny = /^\d/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d) return d;
      // Stesso numero scritto in modo diverso (`01` e `1`): decide la lunghezza.
      if (x.length !== y.length) return x.length - y.length;
    }
    return x < y ? -1 : 1;
  }
  return pa.length - pb.length || (a < b ? -1 : a > b ? 1 : 0);
}

/** Il testo del file: intestazione, voci ordinate, righe conservate (ADR-001 D3). */
export function serializeLayout(file: LayoutFile): string {
  const out = [LAYOUT_HEADER];
  for (const view of [...file.views.keys()].sort(naturalCompare)) {
    const v = file.views.get(view)!;
    for (const key of [...v.nodes.keys()].sort(naturalCompare)) {
      const p = v.nodes.get(key)!;
      out.push(`%% ${view} node ${key} {"x":${Math.round(p.x)},"y":${Math.round(p.y)}}`);
    }
    for (const key of [...v.links.keys()].sort(naturalCompare)) {
      out.push(`%% ${view} edge ${key} ${shapeJson(v.links.get(key)!)}`);
    }
  }
  out.push(...file.kept);
  return out.join('\n') + '\n';
}

/** Le proprietà sempre nello stesso ordine. */
function shapeJson(s: LinkShape): string {
  const o: LinkShape = {};
  if (s.route) o.route = s.route;
  if (s.points?.length) o.points = s.points.map(([x, y]) => [Math.round(x), Math.round(y)]);
  if (s.from) o.from = s.from;
  if (s.to) o.to = s.to;
  return JSON.stringify(o);
}

/** Il layout salvato di una vista; `undefined` se la vista è automatica (nessuna voce, ADR-007 D2). */
export function viewLayout(file: LayoutFile, view: ViewId): ViewLayout | undefined {
  const v = file.views.get(view);
  if (!v || (!v.nodes.size && !v.links.size)) return undefined;
  return { nodes: Object.fromEntries(v.nodes), links: Object.fromEntries(v.links) };
}

/**
 * Salva voci di una vista. Con `replace` la vista viene fissata per intero: le sue voci precedenti si tolgono
 * (ADR-007 D2). Modifica `file`.
 */
export function updateView(
  file: LayoutFile,
  view: ViewId,
  change: { nodes?: Record<string, NodePosition>; links?: Record<string, LinkShape> },
  replace = false,
): void {
  if (replace) file.views.delete(view);
  const v = entriesOf(file, view);
  for (const [key, p] of Object.entries(change.nodes ?? {})) v.nodes.set(key, p);
  for (const [key, s] of Object.entries(change.links ?? {})) v.links.set(key, s);
  if (!v.nodes.size && !v.links.size) file.views.delete(view);
}

/** Toglie tutte le voci di una vista, che torna automatica (ADR-007 D2). Modifica `file`. */
export function clearView(file: LayoutFile, view: ViewId): void {
  file.views.delete(view);
}

const isKey = (key: string) => key.length > 0 && key.length <= MAX_KEY && !/\s/.test(key);
const MAX_ENTRIES = 20000;

/**
 * Controlla il corpo di `PUT /api/layout` (`LayoutRequest`): voci con chiavi senza spazi, posizioni e forme valide,
 * normalizzate come nel file. Restituisce un messaggio se non è valido.
 */
export function layoutChange(data: unknown):
  | {
      view: ViewId;
      replace: boolean;
      nodes: Record<string, NodePosition>;
      links: Record<string, LinkShape>;
    }
  | string {
  if (typeof data !== 'object' || data === null) return 'Richiesta non valida';
  const { view, replace, nodes = {}, links = {} } = data as Record<string, unknown>;
  if (typeof view !== 'string' || !isKey(view)) return 'Vista non valida';
  if (replace !== undefined && typeof replace !== 'boolean') return '`replace` non valido';
  if (typeof nodes !== 'object' || nodes === null || Array.isArray(nodes)) return 'Nodi non validi';
  if (typeof links !== 'object' || links === null || Array.isArray(links))
    return 'Collegamenti non validi';
  const nodeEntries = Object.entries(nodes);
  const linkEntries = Object.entries(links);
  if (nodeEntries.length + linkEntries.length > MAX_ENTRIES) return 'Troppe voci';
  const outNodes: Record<string, NodePosition> = {};
  for (const [key, value] of nodeEntries) {
    const p = nodePosition(value);
    if (!isKey(key) || !p) return `Posizione non valida: ${key}`;
    Object.defineProperty(outNodes, key, { value: p, enumerable: true });
  }
  const outLinks: Record<string, LinkShape> = {};
  for (const [key, value] of linkEntries) {
    const s = linkShape(value);
    if (!isKey(key) || !isLinkKey(key) || !s) return `Forma non valida: ${key}`;
    Object.defineProperty(outLinks, key, { value: s, enumerable: true });
  }
  return { view, replace: replace ?? false, nodes: outNodes, links: outLinks };
}
