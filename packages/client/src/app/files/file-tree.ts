import type {
  FileElement,
  FileEntry,
  FileFolder,
  FilesResponse,
  ViewId,
} from '@visualspec/protocol';
import { MESSAGES } from '../i18n';
import { ALL_OVERVIEW, type Place } from '../navigation';
import type { Category } from './category-icon';

/** The data of a file list entry (Requirement 4). */
export interface FileItem {
  kind: 'view' | 'folder' | 'file' | 'entry';
  /** The kind, shown with an icon (Requirement 4). */
  category?: Category;
  /** The type of the main element, which gives the icon its colour. */
  type?: string;
  /** Main text: element identifier, view or file name. */
  name: string;
  /** Title of the element or of the document. */
  title?: string;
  /** The status, one of the format description's. */
  status?: string;
  /** Number of warnings of the file (Requirement 14). */
  warnings: number;
  /** The place that opens when the entry is selected; a folder without elements has none. */
  place?: Place;
  diagram?: boolean;
  /** For a folder that is an element, the document to open for the element. */
  document?: string;
  /**
   * The file holds the main element of its view (a change's proposal, not one of its deltas): among the files of a
   * view it is the one that represents it.
   */
  main?: boolean;
}

/** An entry of the file tree. */
export interface FileNode {
  /**
   * Stable key: `view:…`, `dir:…`, `file:…` or `entry:…`; it keeps folders open when the tree is rebuilt.
   */
  key: string;
  /** The text the filter acts on. */
  label: string;
  data: FileItem;
  children?: FileNode[];
  /** Open at the start (folders and documents with several elements, like `decisions.md`). */
  expanded?: boolean;
  leaf?: boolean;
  selectable?: boolean;
  /** Class of the entry: `LAST_VIEW_CLASS` on the overview at the top. */
  styleClass?: string;
}

/** The kind and type of a file: from the type of its main element, otherwise document or diagram. */
function fileCategory(f: FileEntry): Pick<FileItem, 'category' | 'type'> {
  if (f.type) return { category: 'elements', type: f.type };
  return { category: f.kind === 'diagram' ? 'diagram' : 'document' };
}

/** The class of the overview at the top, which separates it from the files (the style is in `file-list.ts`). */
export const LAST_VIEW_CLASS = 'vs-last-view';

const byName = (a: string, b: string) => a.localeCompare(b, 'it', { numeric: true });

/** The prefix to remove from paths: the root of the list, the format folder (ADR-012 D4). */
export function rootPrefix(files: Pick<FilesResponse, 'root'>): string {
  return files.root ? `${files.root}/` : '';
}

/**
 * The file tree (Requirement 4; ADR-012 D5): at the top the overview, then the folders and files of the format
 * folder, with the main elements of a document that has several under the document. A folder with elements opens its
 * view; a folder that is an element (a change, a capability) shows its header, title and status, and opens its view.
 * Paths are relative to the format folder. The label of every entry is the text the filter acts on. `viewNames` are
 * the names of the application's views in the interface language (Requirement 18).
 */
export function fileTree(
  files: FilesResponse,
  viewNames: Record<string, string> = MESSAGES.it.views,
): FileNode[] {
  const overview = viewNames['all'] ?? 'all';
  const top: FileNode = {
    key: 'view:all',
    label: overview,
    leaf: true,
    styleClass: LAST_VIEW_CLASS,
    data: {
      kind: 'view',
      name: overview,
      category: 'overview',
      warnings: 0,
      place: { mode: 'graph', view: 'all', overview: ALL_OVERVIEW },
    },
  };

  const prefix = rootPrefix(files);
  const shown = new Map(files.folders.map((f) => [f.path, f]));
  const root: FileNode[] = [];
  const folders = new Map<string, FileNode>();
  const folderOf = (dir: string): FileNode[] => {
    if (!dir) return root;
    let node = folders.get(dir);
    if (!node) {
      const slash = dir.lastIndexOf('/');
      node = folderNode(dir, dir.slice(slash + 1), shown.get(prefix + dir));
      folders.set(dir, node);
      folderOf(slash < 0 ? '' : dir.slice(0, slash)).push(node);
    }
    return node.children!;
  };

  for (const f of files.files) {
    const rel = f.path.startsWith(prefix) ? f.path.slice(prefix.length) : f.path;
    const slash = rel.lastIndexOf('/');
    const dir = slash < 0 ? '' : rel.slice(0, slash);
    // The document that defines the element of its folder (a change's proposal): the folder already shows the
    // element, the file is shown with its name.
    const owner = shown.get(prefix + dir)?.element?.id;
    const entry = owner && f.element?.id === owner ? withoutElement(f) : f;
    folderOf(dir).push(fileNode(entry, rel.slice(slash + 1), f.element));
  }
  sortNodes(root);
  return [top, ...root];
}

/** A folder: with its view, if it has one, and with the element it is, if it is one. */
function folderNode(dir: string, name: string, folder: FileFolder | undefined): FileNode {
  const e = folder?.element;
  const item: FileItem = {
    kind: 'folder',
    name: e?.header ?? name,
    category: 'folder',
    warnings: 0,
  };
  if (e) {
    item.type = e.type;
    if (e.title) item.title = e.title;
    if (e.status) item.status = e.status;
  }
  if (folder?.document) item.document = folder.document;
  if (folder) item.place = { mode: 'graph', view: folder.view };
  return {
    key: `dir:${dir}`,
    label: [item.name, item.title, e && e.header !== name ? name : ''].filter(Boolean).join(' '),
    selectable: !!folder,
    expanded: true,
    children: [],
    data: item,
  };
}

/** A file without its element and title, which are already shown on the folder. */
function withoutElement(f: FileEntry): FileEntry {
  const rest = { ...f };
  delete rest.element;
  delete rest.title;
  return rest;
}

function fileNode(f: FileEntry, name: string, main = f.element): FileNode {
  const e = f.element;
  const item: FileItem = {
    kind: 'file',
    name: e?.header ?? name,
    ...fileCategory(f),
    warnings: f.warnings.length,
    // A file that opens as text (a change's proposal) keeps the graph view for the switch.
    place: f.view
      ? { mode: f.document ? 'document' : 'graph', view: f.view, path: f.path }
      : { mode: 'document', path: f.path },
  };
  const title = e?.title ?? f.title;
  if (title) item.title = title;
  if (e?.status) item.status = e.status;
  if (f.kind === 'diagram') item.diagram = true;
  if (main && f.view && main.view === f.view) item.main = true;
  const node: FileNode = {
    key: `file:${f.path}`,
    label: [item.name, title, e ? name : ''].filter(Boolean).join(' '),
    data: item,
  };
  if (f.entries?.length) {
    node.expanded = true;
    node.children = f.entries.map((a, i) => entryNode(a, f.path, i));
  } else node.leaf = true;
  return node;
}

/** A main element of a document that has several (an ADR of `decisions.md`). */
function entryNode(a: FileElement, path: string, index: number): FileNode {
  return {
    // The same element can appear in several files or twice in the same file (a duplicate with a warning).
    key: `entry:${path}#${a.id}#${index}`,
    label: `${a.header} ${a.title}`,
    leaf: true,
    data: {
      kind: 'entry',
      name: a.header,
      category: 'elements',
      type: a.type,
      title: a.title,
      ...(a.status ? { status: a.status } : {}),
      warnings: 0,
      place: { mode: 'graph', view: a.view, path },
    },
  };
}

/** Folders before files, then in name order with numbers compared as numbers. */
function sortNodes(nodes: FileNode[]): void {
  nodes.sort((a, b) => {
    const fa = a.data?.kind === 'folder' ? 0 : 1;
    const fb = b.data?.kind === 'folder' ? 0 : 1;
    return fa - fb || byName(String(a.key), String(b.key));
  });
  for (const n of nodes) if (n.data?.kind === 'folder' && n.children) sortNodes(n.children);
}

/** All the entries of the tree, depth first. */
export function* allNodes(nodes: FileNode[]): Generator<FileNode> {
  for (const n of nodes) {
    yield n;
    if (n.children) yield* allNodes(n.children);
  }
}

/**
 * The entry matching a place, to show as selected: the one with the same graph view and the same file, if the place
 * has one; otherwise the one with the same view (the folder or the view at the top before the files, and among a
 * view's files the one of its main element), or the one of the same file.
 */
export function nodeForPlace(nodes: FileNode[], place: Place | undefined): FileNode | undefined {
  if (!place) return undefined;
  if (place.view) {
    // The file we came from, if it opens the same view: a change's `tasks.md`, not its folder.
    if (place.path) {
      for (const n of allNodes(nodes)) {
        const p = n.data?.place;
        if (p?.view === place.view && p.path === place.path) return n;
      }
    }
    return viewNode(nodes, place.view);
  }
  for (const n of allNodes(nodes)) {
    const p = n.data?.place;
    if (place.path && p?.path === place.path && n.data?.kind === 'file') return n;
  }
  return undefined;
}

/**
 * The entry of a graph view among those `accept` allows: the view at the top of the list or an ADR entry, or the file
 * of its main element, or the first of its files.
 */
function viewNode(
  nodes: FileNode[],
  view: ViewId,
  accept: (n: FileNode) => boolean = () => true,
): FileNode | undefined {
  let first: FileNode | undefined;
  for (const n of allNodes(nodes)) {
    if (n.data?.place?.view !== view || !accept(n)) continue;
    if (n.data.kind !== 'file' || n.data.main) return n;
    first ??= n;
  }
  return first;
}

/**
 * The file to show in the document view of a graph view (Graph / Document switch, Requirement 4): for a folder that is
 * an element, the element's document, even if it opens another view (the design of a change without a proposal).
 */
export function documentOf(nodes: FileNode[], view: ViewId): string | undefined {
  const data = viewNode(nodes, view, (n) => !!(n.data.document ?? n.data.place?.path))?.data;
  return data?.document ?? data?.place?.path;
}

/**
 * The entries matching the filter (Requirement 4): an entry stays if its text contains the searched one, with all its
 * descendants, or if one of its descendants stays, and then it is open. Without text the tree does not change.
 */
export function filterNodes(nodes: FileNode[], query: string): FileNode[] {
  const q = query.trim().toLocaleLowerCase('it');
  if (!q) return nodes;
  const matches = (n: FileNode) => n.label.toLocaleLowerCase('it').includes(q);
  const visit = (list: FileNode[]): FileNode[] =>
    list.flatMap((n) => {
      if (matches(n)) return [n];
      const children = n.children ? visit(n.children) : [];
      return children.length ? [{ ...n, children, expanded: true }] : [];
    });
  return visit(nodes);
}
