import type {
  LayoutDirection,
  LinkRoute,
  LinkShape,
  NodePosition,
  ViewId,
  ViewFrame,
  ViewLayout,
  Warning,
} from '@visualspec/protocol';

/**
 * Il file `visualspec.layout` (ADR-001): lettura tollerante, scrittura deterministica e modifiche. Funzioni pure: il
 * server legge e scrive il file sul disco.
 */

/** Le voci di una vista. */
export interface ViewEntries {
  /** La direzione del layout automatico scelta dall'utente (riga `view`); assente se vale quella predefinita. */
  direction?: LayoutDirection;
  /** L'inquadratura con cui l'utente ha lasciato la vista (riga `view`). */
  frame?: ViewFrame;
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
const VIEW_ENTRY = /^%%\s+(\S+)\s+view\s+(\{.*\})\s*$/;
export const LAYOUT_DIRECTIONS: readonly LayoutDirection[] = ['down', 'right', 'up'];
const ANCHOR = /^(left|right|top|bottom)(?: (0(?:\.\d+)?|1(?:\.0+)?))?$/;
const ROUTES: readonly LinkRoute[] = ['straight', 'orthogonal'];
/** Limiti per i valori che arrivano dal file o dal client: coordinate assurde vengono rifiutate. */
const MAX_COORD = 1e7;
const MAX_POINTS = 500;
const MAX_KEY = 400;
const MIN_ZOOM = 0.01;
const MAX_ZOOM = 10;

/** Un file vuoto, come quando `visualspec.layout` non esiste. */
export function emptyLayout(path: string): LayoutFile {
  return { path, views: new Map(), kept: [], warnings: [] };
}

/** Legge il file (ADR-001 D2 e D4). Non lancia mai eccezioni: le righe non valide restano e diventano avvisi. */
export function parseLayout(text: string, path: string): LayoutFile {
  const file = emptyLayout(path);
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  /** Le viste di cui si è già letta la riga `view`. */
  const viewLines = new Set<string>();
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
    const map: Map<string, unknown> | undefined =
      entry.type === 'node' ? v.nodes : entry.type === 'edge' ? v.links : undefined;
    if (map ? map.has(entry.key) : viewLines.has(entry.view)) {
      file.warnings.push({
        kind: 'layout-voce-duplicata',
        params: { view: entry.view, key: entry.key },
        path,
        line: i + 1,
      });
      return;
    }
    if (map) map.set(entry.key, entry.value);
    else {
      viewLines.add(entry.view);
      Object.assign(v, entry.value);
    }
  });
  return file;
}

type Entry =
  | { view: string; type: 'node'; key: string; value: NodePosition }
  | { view: string; type: 'edge'; key: string; value: LinkShape }
  | { view: string; type: 'view'; key: 'view'; value: ViewSettings };

/** Le impostazioni della riga di una vista. */
type ViewSettings = { direction?: LayoutDirection; frame?: ViewFrame };

function parseEntry(line: string): Entry | undefined {
  const viewLine = VIEW_ENTRY.exec(line);
  if (viewLine) {
    const [, view, json] = viewLine as unknown as [string, string, string];
    const value = view.length <= MAX_KEY ? viewSettings(parseJson(json)) : undefined;
    return value && { view, type: 'view', key: 'view', value };
  }
  const m = ENTRY.exec(line);
  if (!m) return undefined;
  const [, view, type, key, json] = m as unknown as [string, string, string, string, string];
  if (key.length > MAX_KEY || view.length > MAX_KEY) return undefined;
  const data = parseJson(json);
  if (type === 'node') {
    const value = nodePosition(data);
    return value && { view, type, key, value };
  }
  if (!isLinkKey(key)) return undefined;
  const value = linkShape(data);
  return value && { view, type: 'edge', key, value };
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

/**
 * Le impostazioni della riga di una vista, `{"direction":"up","zoom":0.8,"origin":[320,240]}` (ADR-001 D2): ognuna è
 * facoltativa, ma quelle presenti devono essere valide e almeno una deve esserci; altrimenti `undefined`.
 */
function viewSettings(data: unknown): ViewSettings | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const { direction, zoom, origin } = data as Record<string, unknown>;
  const out: ViewSettings = {};
  if (direction !== undefined) {
    if (!LAYOUT_DIRECTIONS.includes(direction as LayoutDirection)) return undefined;
    out.direction = direction as LayoutDirection;
  }
  if (zoom !== undefined || origin !== undefined) {
    const frame = viewFrame({ zoom, origin });
    if (!frame) return undefined;
    out.frame = frame;
  }
  return out.direction || out.frame ? out : undefined;
}

/** Un'inquadratura valida, normalizzata come nel file: zoom a due decimali, origine intera; altrimenti `undefined`. */
export function viewFrame(data: unknown): ViewFrame | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const { zoom, origin } = data as Record<string, unknown>;
  if (typeof zoom !== 'number' || !(zoom >= MIN_ZOOM && zoom <= MAX_ZOOM)) return undefined;
  if (!Array.isArray(origin) || origin.length !== 2) return undefined;
  if (!origin.every((c) => typeof c === 'number' && Number.isFinite(c) && Math.abs(c) <= MAX_COORD))
    return undefined;
  const [x, y] = origin as [number, number];
  return { zoom: Math.round(zoom * 100) / 100, origin: [Math.round(x), Math.round(y)] };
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
    if (v.direction || v.frame) out.push(`%% ${view} view ${settingsJson(v)}`);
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

/** Le impostazioni della vista, sempre nello stesso ordine. */
function settingsJson(v: ViewEntries): string {
  const o: Record<string, unknown> = {};
  if (v.direction) o['direction'] = v.direction;
  if (v.frame) {
    o['zoom'] = Math.round(v.frame.zoom * 100) / 100;
    o['origin'] = v.frame.origin.map(Math.round);
  }
  return JSON.stringify(o);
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

/** La direzione del layout automatico scelta per una vista; `undefined` se vale quella predefinita (ADR-007 D2). */
export function layoutDirection(file: LayoutFile, view: ViewId): LayoutDirection | undefined {
  return file.views.get(view)?.direction;
}

/** L'inquadratura salvata di una vista; `undefined` se l'utente non l'ha mai spostata. */
export function layoutFrame(file: LayoutFile, view: ViewId): ViewFrame | undefined {
  return file.views.get(view)?.frame;
}

/**
 * Salva voci di una vista. Con `replace` la vista viene fissata per intero: le sue posizioni e i suoi collegamenti
 * precedenti si tolgono, direzione e inquadratura restano (ADR-007 D2). L'inquadratura da sola non fissa la vista.
 * Modifica `file`.
 */
export function updateView(
  file: LayoutFile,
  view: ViewId,
  change: {
    nodes?: Record<string, NodePosition>;
    links?: Record<string, LinkShape>;
    frame?: ViewFrame;
  },
  replace = false,
): void {
  const v = entriesOf(file, view);
  if (replace) {
    v.nodes.clear();
    v.links.clear();
  }
  for (const [key, p] of Object.entries(change.nodes ?? {})) v.nodes.set(key, p);
  for (const [key, s] of Object.entries(change.links ?? {})) v.links.set(key, s);
  if (change.frame) v.frame = change.frame;
  pruneView(file, view);
}

/**
 * Toglie posizioni, collegamenti e inquadratura di una vista, che torna automatica, e ne imposta la direzione: senza
 * direzione vale quella predefinita (ADR-007 D2). Modifica `file`.
 */
export function clearView(file: LayoutFile, view: ViewId, direction?: LayoutDirection): void {
  const v = entriesOf(file, view);
  v.nodes.clear();
  v.links.clear();
  delete v.frame;
  if (direction) v.direction = direction;
  else delete v.direction;
  pruneView(file, view);
}

/** Una vista senza voci non resta nella mappa. */
export function pruneView(file: LayoutFile, view: ViewId): void {
  const v = file.views.get(view);
  if (v && !v.direction && !v.frame && !v.nodes.size && !v.links.size) file.views.delete(view);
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
      frame?: ViewFrame;
    }
  | string {
  if (typeof data !== 'object' || data === null) return 'Richiesta non valida';
  const { view, replace, nodes = {}, links = {}, frame } = data as Record<string, unknown>;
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
  const outFrame = frame === undefined ? undefined : viewFrame(frame);
  if (frame !== undefined && !outFrame) return 'Inquadratura non valida';
  return {
    view,
    replace: replace ?? false,
    nodes: outNodes,
    links: outLinks,
    ...(outFrame ? { frame: outFrame } : {}),
  };
}
