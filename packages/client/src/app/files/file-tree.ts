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

/** I dati di una voce dell'elenco dei file (Requisito 4). */
export interface FileItem {
  kind: 'view' | 'folder' | 'file' | 'entry';
  /** Il genere, mostrato con un'icona (Requisito 4). */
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
  /** Il luogo che si apre selezionando la voce; una cartella senza elementi non ne ha. */
  place?: Place;
  diagram?: boolean;
  /** Per una cartella che è un elemento, il documento da aprire per l'elemento. */
  document?: string;
  /**
   * Il file contiene l'elemento principale della sua vista (la proposta di una change, non una sua delta): tra i file
   * di una vista è quello che la rappresenta.
   */
  main?: boolean;
}

/** Una voce dell'albero dei file. */
export interface FileNode {
  /**
   * Chiave stabile: `view:…`, `dir:…`, `file:…` o `entry:…`; tiene aperte le cartelle quando l'albero si ricostruisce.
   */
  key: string;
  /** Il testo su cui agisce il filtro. */
  label: string;
  data: FileItem;
  children?: FileNode[];
  /** Aperta all'inizio (cartelle e documenti con più elementi, come `decisions.md`). */
  expanded?: boolean;
  leaf?: boolean;
  selectable?: boolean;
  /** Classe della voce: `LAST_VIEW_CLASS` sulla vista d'insieme in cima. */
  styleClass?: string;
}

/** Il genere e il tipo di un file: dal tipo del suo elemento principale, altrimenti documento o diagramma. */
function fileCategory(f: FileEntry): Pick<FileItem, 'category' | 'type'> {
  if (f.type) return { category: 'elements', type: f.type };
  return { category: f.kind === 'diagram' ? 'diagram' : 'document' };
}

/** La classe della vista d'insieme in cima, che la separa dai file (lo stile è in `file-list.ts`). */
export const LAST_VIEW_CLASS = 'vs-last-view';

const byName = (a: string, b: string) => a.localeCompare(b, 'it', { numeric: true });

/** Il prefisso da togliere ai percorsi: la radice dell'elenco, la cartella del formato (ADR-012 D4). */
export function rootPrefix(files: Pick<FilesResponse, 'root'>): string {
  return files.root ? `${files.root}/` : '';
}

/**
 * L'albero dei file (Requisito 4; ADR-012 D5): in cima la vista d'insieme, poi le cartelle e i file della cartella del
 * formato, con gli elementi principali di un documento che ne ha più di uno sotto il documento. Una cartella con
 * elementi apre la sua vista; una cartella che è un elemento (una change, una capability) ne mostra intestazione,
 * titolo e stato, e apre la sua vista. I percorsi sono relativi alla cartella del formato. L'etichetta di ogni voce è
 * il testo su cui agisce il filtro. `viewNames` sono i nomi delle viste dell'applicazione nella lingua dell'interfaccia
 * (Requisito 18).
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
    // Il documento che definisce l'elemento della sua cartella (la proposta di una change): l'elemento lo mostra già
    // la cartella, il file si mostra con il suo nome.
    const owner = shown.get(prefix + dir)?.element?.id;
    const entry = owner && f.element?.id === owner ? withoutElement(f) : f;
    folderOf(dir).push(fileNode(entry, rel.slice(slash + 1), f.element));
  }
  sortNodes(root);
  return [top, ...root];
}

/** Una cartella: con la sua vista, se ne ha una, e con l'elemento che è, se lo è. */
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

/** Un file senza il suo elemento e il suo titolo, che si mostrano già sulla cartella. */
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
    // Un file che si apre come testo (la proposta di una change) tiene la vista grafica per il selettore.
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

/** Un elemento principale di un documento che ne ha più di uno (un ADR di `decisions.md`). */
function entryNode(a: FileElement, path: string, index: number): FileNode {
  return {
    // Lo stesso elemento può comparire in più file o due volte nello stesso file (un duplicato con avviso).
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
 * La voce che corrisponde a un luogo, da mostrare selezionata: quella con la stessa vista grafica e lo stesso file,
 * se il luogo ne ha uno; altrimenti quella con la stessa vista (la cartella o la vista in cima prima dei file, e tra i
 * file di una vista quello del suo elemento principale), oppure quella dello stesso file.
 */
export function nodeForPlace(nodes: FileNode[], place: Place | undefined): FileNode | undefined {
  if (!place) return undefined;
  if (place.view) {
    // Il file da cui si è arrivati, se apre la stessa vista: `tasks.md` di una change, non la sua cartella.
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

/**
 * Il file da mostrare nella vista documento di una vista grafica (selettore Grafo / Documento, Requisito 4): per una
 * cartella che è un elemento, il documento dell'elemento, anche se apre un'altra vista (il design di una change senza
 * proposta).
 */
export function documentOf(nodes: FileNode[], view: ViewId): string | undefined {
  const data = viewNode(nodes, view, (n) => !!(n.data.document ?? n.data.place?.path))?.data;
  return data?.document ?? data?.place?.path;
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
