import type {
  FileElement,
  FileEntry,
  FileFolder,
  FilesResponse,
  Warning,
} from '@visualspec/protocol';
import { statusOf, type Element, type ResolvedProject } from '../model/types';
import { structureOf } from './structure';
import { containersOf } from './containers';

/**
 * L'elenco dei file a sinistra (Requisito 4; ADR-012 D5): tutti i documenti markdown e i file di diagramma della
 * cartella del formato, con l'elemento principale di ogni documento, gli elementi principali di un documento che ne
 * ha più di uno, la vista che ogni documento apre, le cartelle con una vista e gli avvisi di ogni file
 * (Requisito 14). Gli avvisi di `visualspec.layout`, che non è nell'elenco, sono tra quelli del
 * progetto, con il loro percorso, insieme agli altri avvisi che non vengono dai documenti (es. osservazione della
 * cartella non riuscita). Il numero delle voci orfane del layout lo calcola chi chiama (`layoutOrphans`), che può
 * ricordarlo finché layout e progetto non cambiano.
 */
export function fileList(
  project: ResolvedProject,
  layout: { warnings: Warning[]; orphans: number } = { warnings: [], orphans: 0 },
): FilesResponse {
  const containers = containersOf(project);
  const documents = new Map(project.content.documents.map((d) => [d.path, d]));
  const warningsOf = new Map<string, FileEntry['warnings']>();
  for (const w of project.warnings) {
    const list = warningsOf.get(w.path) ?? [];
    list.push(w);
    warningsOf.set(w.path, list);
  }
  const entry = (e: Element): FileElement => ({
    id: e.id,
    type: e.type,
    header: e.header,
    title: e.title,
    ...(statusOf(project, e) ? { status: statusOf(project, e)! } : {}),
    view: containers.viewOf(e),
    line: e.line,
  });

  const files: FileEntry[] = [];
  for (const f of project.content.files) {
    if (f.kind === 'layout') continue;
    const doc = documents.get(f.path);
    const kind = f.format ? 'document' : f.kind === 'diagram' ? 'diagram' : 'markdown';
    const file: FileEntry = { path: f.path, kind, warnings: warningsOf.get(f.path) ?? [] };
    const info = containers.documents.get(f.path);
    if (info) {
      const { main, folder } = info;
      const single = !info.ownView && main.length === 1 ? main[0] : undefined;
      // Il tipo dell'elemento principale; per un documento di relazioni o senza elementi, quello della cartella che è
      // un elemento (una delta e il design sono file della change), altrimenti quello del primo elemento.
      const type =
        single?.type ??
        folder?.type ??
        main[0]?.type ??
        (doc?.elements[0] ? doc.elements[0].type : undefined);
      if (type) file.type = type;
      // L'elemento principale del file, scartato come duplicato, non vale per il file ma ne dà il titolo; non lo danno
      // le parti di un elemento di un altro documento (le decisioni di design.md) né un elemento contenuto da uno di
      // un altro documento (un requisito di una delta).
      const discarded = doc?.elements.find(
        (e) => project.elements.get(e.id) !== e && e.parent === undefined,
      );
      const title = single?.title ?? doc?.title ?? (!main.length ? discarded?.title : undefined);
      if (title !== undefined) file.title = title;
      if (single) file.element = entry(single);
      if (info.ownView && main.length > 1) file.entries = main.map(entry);
      if (info.view) file.view = info.view;
      if (info.document) file.document = true;
    } else if (doc?.title !== undefined) file.title = doc.title;
    files.push(file);
  }
  // Le cartelle con una vista che l'elenco mostra, cioè che contengono file.
  const shown = new Set<string>();
  for (const f of files) {
    for (let i = f.path.lastIndexOf('/'); i > 0; i = f.path.lastIndexOf('/', i - 1)) {
      shown.add(f.path.slice(0, i));
    }
  }
  const folders: FileFolder[] = [];
  for (const [path, view] of containers.folders) {
    if (!shown.has(path)) continue;
    const e = containers.folderElements.get(path);
    folders.push({ path, view, ...(e ? { element: entry(e), document: e.path } : {}) });
  }
  return {
    root: containers.root,
    folders,
    files,
    warnings: [...(warningsOf.get('') ?? []), ...layout.warnings],
    relationTypes: relationTypes(project),
    layoutOrphans: layout.orphans,
  };
}

/**
 * I tipi delle relazioni del progetto, citazioni escluse: prima quelli che il formato riconosce, nell'ordine della sua
 * descrizione, poi gli altri per nome.
 */
function relationTypes(project: ResolvedProject): FilesResponse['relationTypes'] {
  const known = structureOf(project).description?.relationTypes ?? [];
  const order = new Map(known.map((t, i) => [t.id, i]));
  const rank = (r: { type: string }) => order.get(r.type) ?? order.size;
  const types = new Map<string, FilesResponse['relationTypes'][number]>();
  for (const r of project.relations) {
    if (r.kind === 'typed')
      types.set(r.type, { type: r.type, ...(r.label !== undefined ? { label: r.label } : {}) });
  }
  return [...types.values()].sort(
    (a, b) => rank(a) - rank(b) || (a.label ?? a.type).localeCompare(b.label ?? b.type, 'it'),
  );
}
