import type { FileElement, FileEntry, FilesResponse, Warning } from '@visualspec/protocol';
import { statusOf, type Element, type ResolvedProject } from '../model/types';
import { structureOf } from './structure';
import { catalogOf, OVERVIEW } from './views';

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
  const catalog = catalogOf(project);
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
    view: catalog.viewOf(e),
    line: e.line,
  });

  const files: FileEntry[] = [];
  for (const f of project.content.files) {
    if (f.kind === 'layout') continue;
    const doc = documents.get(f.path);
    const kind = f.format ? 'document' : f.kind === 'diagram' ? 'diagram' : 'markdown';
    const file: FileEntry = { path: f.path, kind, warnings: warningsOf.get(f.path) ?? [] };
    const shown = catalog.file(doc, f);
    // Il tipo che l'adattatore dà al file vale più del primo elemento: un delta di una change contiene requisiti.
    const type =
      shown.element?.type ??
      shown.type ??
      shown.entries?.[0]?.type ??
      (f.format ? doc?.elements[0]?.type : undefined);
    if (type) file.type = type;
    const title = shown.title ?? doc?.title;
    if (title !== undefined) file.title = title;
    if (shown.element) file.element = entry(shown.element);
    if (shown.entries) file.adrs = shown.entries.map(entry);
    if (shown.view) file.view = shown.view;
    files.push(file);
  }
  const collections: FilesResponse['collections'] = {};
  for (const [v, c] of catalog.collections)
    collections[v] = { label: c.label, types: [...c.types] };
  return {
    views: [OVERVIEW, ...catalog.collections.keys()],
    collections,
    root: project.content.format?.root ?? project.content.specRoot,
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
