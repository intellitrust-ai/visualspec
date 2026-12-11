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
 * The `visualspec.layout` file (ADR-001): tolerant reading, deterministic writing and changes. Pure functions: the
 * server reads and writes the file on disk.
 */

/** The entries of a view. */
export interface ViewEntries {
  /** The automatic layout direction chosen by the user (`view` line); absent if the default applies. */
  direction?: LayoutDirection;
  /** The frame the user left the view in (`view` line). */
  frame?: ViewFrame;
  nodes: Map<string, NodePosition>;
  links: Map<string, LinkShape>;
}

export interface LayoutFile {
  /** Path of the file, relative to the project folder. */
  path: string;
  views: Map<ViewId, ViewEntries>;
  /** Lines to keep as they are, at the end of the file: not interpretable, or not starting with `%%` (ADR-001 D3). */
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
/** Limits for the values coming from the file or the client: absurd coordinates are rejected. */
const MAX_COORD = 1e7;
const MAX_POINTS = 500;
const MAX_KEY = 400;
const MIN_ZOOM = 0.01;
const MAX_ZOOM = 10;

/** An empty file, as when `visualspec.layout` does not exist. */
export function emptyLayout(path: string): LayoutFile {
  return { path, views: new Map(), kept: [], warnings: [] };
}

/** Reads the file (ADR-001 D2 and D4). It never throws: invalid lines stay and become warnings. */
export function parseLayout(text: string, path: string): LayoutFile {
  const file = emptyLayout(path);
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  /** The views whose `view` line has already been read. */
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
      file.warnings.push({ kind: 'invalid-layout-line', params: {}, path, line: i + 1 });
      return;
    }
    const v = entriesOf(file, entry.view);
    const map: Map<string, unknown> | undefined =
      entry.type === 'node' ? v.nodes : entry.type === 'edge' ? v.links : undefined;
    if (map ? map.has(entry.key) : viewLines.has(entry.view)) {
      file.warnings.push({
        kind: 'duplicate-layout-entry',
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

/** The settings of a view's line. */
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
 * The settings of a view's line, `{"direction":"up","zoom":0.8,"origin":[320,240]}` (ADR-001 D2): each is optional,
 * but those present must be valid and at least one must be there; otherwise `undefined`.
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

/** A valid frame, normalised as in the file: zoom with two decimals, integer origin; otherwise `undefined`. */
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

/** `source>type>target`, with three non-empty parts. */
const isLinkKey = (key: string) => {
  const parts = key.split('>');
  return parts.length === 3 && parts.every((p) => p.length > 0);
};

const isCoord = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORD;

/** A valid position, with rounded coordinates; `undefined` if it is not. */
export function nodePosition(data: unknown): NodePosition | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const { x, y } = data as Record<string, unknown>;
  return isCoord(x) && isCoord(y) ? { x: Math.round(x), y: Math.round(y) } : undefined;
}

/** A valid and normalised link shape (ADR-001 D2 and D3); `undefined` if it is not. */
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
 * A valid anchor in the form written in the file: the side, followed by the position with at most two decimals if it
 * is not the middle (ADR-001 D2 and D3).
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
 * Deterministic comparison, the same on every machine: numbers as numbers (`Req-2` before `Req-10`), case-insensitive,
 * and on a tie the exact comparison (ADR-001 D3).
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
      // The same number written differently (`01` and `1`): the length decides.
      if (x.length !== y.length) return x.length - y.length;
    }
    return x < y ? -1 : 1;
  }
  return pa.length - pb.length || (a < b ? -1 : a > b ? 1 : 0);
}

/** The text of the file: header, sorted entries, kept lines (ADR-001 D3). */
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

/** The settings of the view, always in the same order. */
function settingsJson(v: ViewEntries): string {
  const o: Record<string, unknown> = {};
  if (v.direction) o['direction'] = v.direction;
  if (v.frame) {
    o['zoom'] = Math.round(v.frame.zoom * 100) / 100;
    o['origin'] = v.frame.origin.map(Math.round);
  }
  return JSON.stringify(o);
}

/** The properties always in the same order. */
function shapeJson(s: LinkShape): string {
  const o: LinkShape = {};
  if (s.route) o.route = s.route;
  if (s.points?.length) o.points = s.points.map(([x, y]) => [Math.round(x), Math.round(y)]);
  if (s.from) o.from = s.from;
  if (s.to) o.to = s.to;
  return JSON.stringify(o);
}

/** The saved layout of a view; `undefined` if the view is automatic (no entries, ADR-007 D2). */
export function viewLayout(file: LayoutFile, view: ViewId): ViewLayout | undefined {
  const v = file.views.get(view);
  if (!v || (!v.nodes.size && !v.links.size)) return undefined;
  return { nodes: Object.fromEntries(v.nodes), links: Object.fromEntries(v.links) };
}

/** The automatic layout direction chosen for a view; `undefined` if the default applies (ADR-007 D2). */
export function layoutDirection(file: LayoutFile, view: ViewId): LayoutDirection | undefined {
  return file.views.get(view)?.direction;
}

/** The saved frame of a view; `undefined` if the user never moved it. */
export function layoutFrame(file: LayoutFile, view: ViewId): ViewFrame | undefined {
  return file.views.get(view)?.frame;
}

/**
 * Saves entries of a view. With `replace` the whole view is fixed: its previous positions and links are removed,
 * direction and frame stay (ADR-007 D2). The frame alone does not fix the view. Changes `file`.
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
 * Removes the positions, links and frame of a view, which becomes automatic again, and sets its direction: without a
 * direction the default applies (ADR-007 D2). Changes `file`.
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

/** A view without entries does not stay in the map. */
export function pruneView(file: LayoutFile, view: ViewId): void {
  const v = file.views.get(view);
  if (v && !v.direction && !v.frame && !v.nodes.size && !v.links.size) file.views.delete(view);
}

const isKey = (key: string) => key.length > 0 && key.length <= MAX_KEY && !/\s/.test(key);
const MAX_ENTRIES = 20000;

/**
 * Checks the body of `PUT /api/layout` (`LayoutRequest`): entries with keys without spaces, valid positions and
 * shapes, normalised as in the file. Returns a message if it is not valid.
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
  if (typeof data !== 'object' || data === null) return 'Invalid request';
  const { view, replace, nodes = {}, links = {}, frame } = data as Record<string, unknown>;
  if (typeof view !== 'string' || !isKey(view)) return 'Invalid view';
  if (replace !== undefined && typeof replace !== 'boolean') return 'Invalid `replace`';
  if (typeof nodes !== 'object' || nodes === null || Array.isArray(nodes)) return 'Invalid nodes';
  if (typeof links !== 'object' || links === null || Array.isArray(links)) return 'Invalid links';
  const nodeEntries = Object.entries(nodes);
  const linkEntries = Object.entries(links);
  if (nodeEntries.length + linkEntries.length > MAX_ENTRIES) return 'Too many entries';
  const outNodes: Record<string, NodePosition> = {};
  for (const [key, value] of nodeEntries) {
    const p = nodePosition(value);
    if (!isKey(key) || !p) return `Invalid position: ${key}`;
    Object.defineProperty(outNodes, key, { value: p, enumerable: true });
  }
  const outLinks: Record<string, LinkShape> = {};
  for (const [key, value] of linkEntries) {
    const s = linkShape(value);
    if (!isKey(key) || !isLinkKey(key) || !s) return `Invalid shape: ${key}`;
    Object.defineProperty(outLinks, key, { value: s, enumerable: true });
  }
  const outFrame = frame === undefined ? undefined : viewFrame(frame);
  if (frame !== undefined && !outFrame) return 'Invalid frame';
  return {
    view,
    replace: replace ?? false,
    nodes: outNodes,
    links: outLinks,
    ...(outFrame ? { frame: outFrame } : {}),
  };
}
