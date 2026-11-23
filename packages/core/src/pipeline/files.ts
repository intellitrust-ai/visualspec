import type {
  ElementRole,
  FileElement,
  FileEntry,
  FileKind,
  FilesResponse,
  ViewId,
  Warning,
} from '@visualspec/protocol';
import type { Element } from '../model/types';
import { CITATION, KNOWN_TYPES } from '../formats/architecture-centric/relation-types';
import type { ResolvedProject } from '../model/types';
import { COLLECTION_VIEWS, viewIds, viewOf } from './views';

/** Il ruolo degli elementi dei file riconosciuti, per la loro icona (ADR-012 D2). */
const FILE_ROLE: Partial<Record<FileKind, ElementRole>> = {
  requirements: 'requisito',
  'requirement-file': 'requisito',
  decisions: 'registro',
  'adr-file': 'registro',
  'plan-file': 'cambiamento',
};

/** Il ruolo degli elementi delle viste di raccolta; la vista d'insieme non ne ha. */
const COLLECTION_ROLE: Partial<Record<ViewId, ElementRole>> = {
  requirements: 'requisito',
  decisions: 'registro',
  plans: 'cambiamento',
};

/**
 * L'elenco dei file a sinistra (Requisito 4): tutti i documenti markdown e i file di diagramma della cartella delle
 * specifiche, con numero, titolo e stato dei file di requisito, di ADR e di piano, gli ADR di `decisions.md` e gli
 * avvisi di ogni file (Requisito 14). Gli avvisi di `visualspec.layout`, che non è nell'elenco, sono tra quelli del
 * progetto, con il loro percorso, insieme agli altri avvisi che non vengono dai documenti (es. osservazione della
 * cartella non riuscita). Il numero delle voci orfane del layout lo calcola chi chiama (`layoutOrphans`), che può
 * ricordarlo finché layout e progetto non cambiano.
 */
export function fileList(
  project: ResolvedProject,
  layout: { warnings: Warning[]; orphans: number } = { warnings: [], orphans: 0 },
): FilesResponse {
  const documents = new Map(project.content.documents.map((d) => [d.path, d]));
  const warningsOf = new Map<string, FileEntry['warnings']>();
  for (const w of project.warnings) {
    const list = warningsOf.get(w.path) ?? [];
    list.push(w);
    warningsOf.set(w.path, list);
  }
  // Un elemento vale per il file solo se non è un duplicato scartato (Requisiti 21.3, 21.4, 21.7).
  const winning = (e: Element) => project.elements.get(e.id) === e;
  const entry = (e: Element): FileElement => ({
    id: e.id,
    header: e.header,
    title: e.title,
    ...('status' in e && e.status ? { status: e.status } : {}),
    view: viewOf(project, e),
    line: e.line,
  });

  const files: FileEntry[] = [];
  for (const f of project.content.files) {
    if (f.kind === 'layout') continue;
    const doc = documents.get(f.path);
    const file: FileEntry = { path: f.path, kind: f.kind, warnings: warningsOf.get(f.path) ?? [] };
    const role = FILE_ROLE[f.kind];
    if (role) file.role = role;
    if (doc?.title) file.title = doc.title;
    switch (f.kind) {
      case 'requirements':
        if ([...project.elements.values()].some((e) => e.kind === 'requirement')) {
          file.view = 'requirements';
        }
        break;
      case 'decisions':
        file.adrs = (doc?.elements ?? []).filter((e) => e.kind === 'adr' && winning(e)).map(entry);
        break;
      case 'requirement-file':
      case 'adr-file':
      case 'plan-file': {
        const kind =
          f.kind === 'requirement-file' ? 'requirement' : f.kind === 'adr-file' ? 'adr' : 'plan';
        const main = doc?.elements.find((e) => e.kind === kind);
        if (main) file.title = main.title;
        if (main && winning(main)) {
          file.element = entry(main);
          // La vista del file: per un file di requisito, solo se il suo Req-N viene da lì.
          if (kind !== 'requirement' || file.element.view === main.id)
            file.view = file.element.view;
        }
        break;
      }
    }
    files.push(file);
  }
  const views = viewIds(project).filter((v) => COLLECTION_VIEWS.includes(v));
  const collections: FilesResponse['collections'] = {};
  for (const v of views) if (COLLECTION_ROLE[v]) collections[v] = COLLECTION_ROLE[v];
  return {
    views,
    collections,
    files,
    warnings: [...(warningsOf.get('') ?? []), ...layout.warnings],
    relationTypes: relationTypes(project),
    layoutOrphans: layout.orphans,
  };
}

/** I tipi delle relazioni del progetto, citazioni escluse: prima i tipi noti nel loro ordine, poi gli altri per nome. */
function relationTypes(project: ResolvedProject): FilesResponse['relationTypes'] {
  const known = new Map(KNOWN_TYPES.map((t, i) => [t, i]));
  const types = new Map<string, FilesResponse['relationTypes'][number]>();
  for (const r of project.relations) {
    if (r.type !== CITATION) types.set(r.type, { type: r.type, label: r.label, role: r.role });
  }
  return [...types.values()].sort(
    (a, b) =>
      (known.get(a.type) ?? known.size) - (known.get(b.type) ?? known.size) ||
      a.label.localeCompare(b.label, 'it'),
  );
}
