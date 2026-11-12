import type { FileElement, FileEntry, FilesResponse, Status, ViewId } from '@visualspec/protocol';
import type { TreeNode } from 'primeng/api';
import { MESSAGES } from '../i18n';
import { ALL_OVERVIEW, type Place } from '../navigation';

/** I dati di una voce dell'elenco dei file (Requisito 4). */
export interface FileItem {
  kind: 'view' | 'folder' | 'file' | 'adr';
  /** Testo principale: identificatore dell'elemento, nome della vista o del file. */
  name: string;
  /** Titolo dell'elemento o del documento. */
  title?: string;
  status?: Status;
  /** Numero degli avvisi del file (Requisito 14). */
  warnings: number;
  /** Il luogo che si apre selezionando la voce; le cartelle non ne hanno. */
  place?: Place;
  diagram?: boolean;
}

export type FileNode = TreeNode<FileItem>;

const byName = (a: string, b: string) => a.localeCompare(b, 'it', { numeric: true });

/**
 * L'albero dei file: in cima la vista dei requisiti e la vista d'insieme, poi i file della cartella delle specifiche
 * organizzati per cartelle, con gli ADR di `decisions.md` sotto il file (Requisito 4). L'etichetta di ogni voce è il
 * testo su cui agisce il filtro. `viewNames` sono i nomi delle viste nella lingua dell'interfaccia (Requisito 18).
 */
export function fileTree(
  files: FilesResponse,
  specRoot = '',
  viewNames: Record<string, string> = MESSAGES.it.views,
): FileNode[] {
  const top: FileNode[] = files.views.map((v) => ({
    key: `view:${v}`,
    label: viewNames[v] ?? v,
    type: 'item',
    leaf: true,
    data: {
      kind: 'view',
      name: viewNames[v] ?? v,
      warnings: 0,
      place: {
        mode: 'graph',
        view: v,
        ...(v === 'all' ? { overview: ALL_OVERVIEW } : {}),
      },
    },
  }));

  const prefix = specRoot ? `${specRoot}/` : '';
  const root: FileNode[] = [];
  const folders = new Map<string, FileNode>();
  const folderOf = (dir: string): FileNode[] => {
    if (!dir) return root;
    let node = folders.get(dir);
    if (!node) {
      const slash = dir.lastIndexOf('/');
      const name = dir.slice(slash + 1);
      node = {
        key: `dir:${dir}`,
        label: name,
        type: 'item',
        selectable: false,
        expanded: true,
        children: [],
        data: { kind: 'folder', name, warnings: 0 },
      };
      folders.set(dir, node);
      folderOf(slash < 0 ? '' : dir.slice(0, slash)).push(node);
    }
    return node.children!;
  };

  for (const f of files.files) {
    const rel = f.path.startsWith(prefix) ? f.path.slice(prefix.length) : f.path;
    const slash = rel.lastIndexOf('/');
    folderOf(slash < 0 ? '' : rel.slice(0, slash)).push(fileNode(f, rel.slice(slash + 1)));
  }
  sortNodes(root);
  return [...top, ...root];
}

function fileNode(f: FileEntry, name: string): FileNode {
  const e = f.element;
  const item: FileItem = {
    kind: 'file',
    name: e?.id ?? name,
    warnings: f.warnings.length,
    place: f.view
      ? { mode: 'graph', view: f.view, path: f.path }
      : { mode: 'document', path: f.path },
  };
  const title = e?.title ?? f.title;
  if (title) item.title = title;
  if (e?.status) item.status = e.status;
  if (f.kind === 'diagram') item.diagram = true;
  const node: FileNode = {
    key: `file:${f.path}`,
    label: [item.name, title, e ? name : ''].filter(Boolean).join(' '),
    type: 'item',
    data: item,
  };
  if (f.adrs?.length) {
    node.expanded = true;
    node.children = f.adrs.map((a, i) => adrNode(a, f.path, i));
  } else node.leaf = true;
  return node;
}

function adrNode(a: FileElement, path: string, index: number): FileNode {
  return {
    // Lo stesso ADR può comparire in più file o due volte nello stesso file (un duplicato con avviso).
    key: `adr:${path}#${a.id}#${index}`,
    label: `${a.id} ${a.title}`,
    type: 'item',
    leaf: true,
    data: {
      kind: 'adr',
      name: a.id,
      title: a.title,
      ...(a.status ? { status: a.status } : {}),
      warnings: 0,
      place: { mode: 'graph', view: a.view, path },
    },
  };
}

/** Cartelle prima dei file, poi in ordine di nome con i numeri confrontati come numeri. */
function sortNodes(nodes: FileNode[]): void {
  nodes.sort((a, b) => {
    const fa = a.data?.kind === 'folder' ? 0 : 1;
    const fb = b.data?.kind === 'folder' ? 0 : 1;
    return fa - fb || byName(String(a.key), String(b.key));
  });
  for (const n of nodes) if (n.data?.kind === 'folder' && n.children) sortNodes(n.children);
}

/** Tutte le voci dell'albero, in profondità. */
export function* allNodes(nodes: FileNode[]): Generator<FileNode> {
  for (const n of nodes) {
    yield n;
    if (n.children) yield* allNodes(n.children);
  }
}

/**
 * La voce che corrisponde a un luogo, da mostrare selezionata: quella con la stessa vista grafica (le viste in cima
 * prima dei file), oppure quella dello stesso file.
 */
export function nodeForPlace(nodes: FileNode[], place: Place | undefined): FileNode | undefined {
  if (!place) return undefined;
  let byPath: FileNode | undefined;
  for (const n of allNodes(nodes)) {
    const p = n.data?.place;
    if (!p) continue;
    if (place.view && p.view === place.view) return n;
    if (!place.view && place.path && p.path === place.path && n.data?.kind === 'file') byPath ??= n;
  }
  return byPath;
}

/** Il file da mostrare nella vista documento di una vista grafica (selettore Grafo / Documento, Requisito 4). */
export function documentOf(nodes: FileNode[], view: ViewId): string | undefined {
  for (const n of allNodes(nodes)) {
    const p = n.data?.place;
    if (p?.view === view && p.path) return p.path;
  }
  return undefined;
}
