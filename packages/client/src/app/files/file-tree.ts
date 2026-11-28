import type { FileElement, FileEntry, FilesResponse, ViewId } from '@visualspec/protocol';
import { MESSAGES, type Lang } from '../i18n';
import { ALL_OVERVIEW, type Place } from '../navigation';
import type { Category } from './category-icon';

/** I dati di una voce dell'elenco dei file (Requisito 4). */
export interface FileItem {
  kind: 'view' | 'folder' | 'file' | 'adr';
  /** Il genere, mostrato con un'icona; le cartelle non ne hanno (Requisito 4). */
  category?: Category;
  /** Il tipo dell'elemento principale, che dà il colore all'icona. */
  type?: string;
  /** Testo principale: identificatore dell'elemento, nome della vista o del file. */
  name: string;
  /** Titolo dell'elemento o del documento. */
  title?: string;
  /** Lo stato, uno della descrizione del formato. */
  status?: string;
  /** Numero degli avvisi del file (Requisito 14). */
  warnings: number;
  /** Il luogo che si apre selezionando la voce; le cartelle non ne hanno. */
  place?: Place;
  diagram?: boolean;
  /**
   * Il file contiene l'elemento principale della sua vista (la proposta di una change, non una sua delta): tra i file
   * di una vista è quello che la rappresenta.
   */
  main?: boolean;
}

/** Una voce dell'albero dei file. */
export interface FileNode {
  /** Chiave stabile: `view:…`, `dir:…`, `file:…` o `adr:…`; tiene aperte le cartelle quando l'albero si ricostruisce. */
  key: string;
  /** Il testo su cui agisce il filtro. */
  label: string;
  data: FileItem;
  children?: FileNode[];
  /** Aperta all'inizio (cartelle e `decisions.md`). */
  expanded?: boolean;
  leaf?: boolean;
  selectable?: boolean;
  /** Classe della voce: `LAST_VIEW_CLASS` sull'ultima vista in cima. */
  styleClass?: string;
}

/** Il genere e il tipo di una vista di raccolta: dal tipo dei suoi elementi; la vista d'insieme ha il suo. */
function viewCategory(files: FilesResponse, view: ViewId): Pick<FileItem, 'category' | 'type'> {
  if (view === 'all') return { category: 'overview' };
  const type = files.collections[view]?.types[0];
  return type ? { category: 'elements', type } : {};
}

/** Il genere e il tipo di un file: dal tipo del suo elemento principale, altrimenti documento o diagramma. */
function fileCategory(f: FileEntry): Pick<FileItem, 'category' | 'type'> {
  if (f.type) return { category: 'elements', type: f.type };
  if (f.kind === 'diagram') return { category: 'diagram' };
  return f.kind === 'layout' ? {} : { category: 'document' };
}

/** La classe dell'ultima vista in cima, che la separa dai file (lo stile è in `file-list.ts`). */
export const LAST_VIEW_CLASS = 'vs-last-view';

const byName = (a: string, b: string) => a.localeCompare(b, 'it', { numeric: true });

/** Il prefisso da togliere ai percorsi: la radice dell'elenco, la cartella del formato (ADR-012 D4). */
export function rootPrefix(files: Pick<FilesResponse, 'root'>): string {
  return files.root ? `${files.root}/` : '';
}

/**
 * L'albero dei file: in cima le viste di raccolta (la vista d'insieme, poi quelle dei formati attivi, con il nome che
 * il formato dà loro), poi i file organizzati per cartelle, con gli ADR di `decisions.md` sotto il file (Requisito 4).
 * I percorsi sono relativi alla cartella del formato. L'etichetta di ogni voce è il testo su cui agisce il filtro. `viewNames` sono i nomi
 * delle viste dell'applicazione nella lingua dell'interfaccia (Requisito 18), `lang` la lingua dei nomi dei formati.
 */
export function fileTree(
  files: FilesResponse,
  viewNames: Record<string, string> = MESSAGES.it.views,
  lang: Lang = 'it',
): FileNode[] {
  const nameOf = (v: ViewId) => files.collections[v]?.label[lang] ?? viewNames[v] ?? v;
  const top: FileNode[] = files.views.map((v, i) => ({
    key: `view:${v}`,
    label: nameOf(v),
    leaf: true,
    ...(i === files.views.length - 1 ? { styleClass: LAST_VIEW_CLASS } : {}),
    data: {
      kind: 'view',
      name: nameOf(v),
      ...viewCategory(files, v),
      warnings: 0,
      place: {
        mode: 'graph',
        view: v,
        ...(v === 'all' ? { overview: ALL_OVERVIEW } : {}),
      },
    },
  }));

  const prefix = rootPrefix(files);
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
    name: e?.header ?? name,
    ...fileCategory(f),
    warnings: f.warnings.length,
    place: f.view
      ? { mode: 'graph', view: f.view, path: f.path }
      : { mode: 'document', path: f.path },
  };
  const title = e?.title ?? f.title;
  if (title) item.title = title;
  if (e?.status) item.status = e.status;
  if (f.kind === 'diagram') item.diagram = true;
  if (e && f.view && e.view === f.view) item.main = true;
  const node: FileNode = {
    key: `file:${f.path}`,
    label: [item.name, title, e ? name : ''].filter(Boolean).join(' '),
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
    leaf: true,
    data: {
      kind: 'adr',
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
 * prima dei file, e tra i file di una vista quello del suo elemento principale), oppure quella dello stesso file.
 */
export function nodeForPlace(nodes: FileNode[], place: Place | undefined): FileNode | undefined {
  if (!place) return undefined;
  if (place.view) return viewNode(nodes, place.view);
  for (const n of allNodes(nodes)) {
    const p = n.data?.place;
    if (place.path && p?.path === place.path && n.data?.kind === 'file') return n;
  }
  return undefined;
}

/**
 * La voce di una vista grafica tra quelle che `accept` ammette: la vista in cima all'elenco o una voce di ADR, oppure il
 * file del suo elemento principale, oppure il primo dei suoi file.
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

/** Il file da mostrare nella vista documento di una vista grafica (selettore Grafo / Documento, Requisito 4). */
export function documentOf(nodes: FileNode[], view: ViewId): string | undefined {
  return viewNode(nodes, view, (n) => !!n.data.place?.path)?.data.place?.path;
}

/**
 * Le voci che corrispondono al filtro (Requisito 4): una voce resta se il suo testo contiene quello cercato, con tutti i
 * suoi discendenti, oppure se resta uno dei suoi discendenti, e allora è aperta. Senza testo l'albero non cambia.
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
