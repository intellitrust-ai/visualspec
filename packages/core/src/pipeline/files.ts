import type { FileElement, FileEntry, FilesResponse, Warning } from '@visualspec/protocol';
import { CITATION_KIND, RELATION_ROLES, type Element, type ResolvedProject } from '../model/types';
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
    header: e.header,
    title: e.title,
    ...(e.status ? { status: e.status } : {}),
    view: catalog.viewOf(e),
    line: e.line,
  });

  const files: FileEntry[] = [];
  for (const f of project.content.files) {
    if (f.kind === 'layout') continue;
    const doc = documents.get(f.path);
    const file: FileEntry = { path: f.path, kind: f.kind, warnings: warningsOf.get(f.path) ?? [] };
    if (f.role) file.role = f.role;
    const shown = catalog.file(doc, f);
    const title = shown.title ?? doc?.title;
    if (title !== undefined) file.title = title;
    if (shown.element) file.element = entry(shown.element);
    if (shown.entries) file.adrs = shown.entries.map(entry);
    if (shown.view) file.view = shown.view;
    files.push(file);
  }
  const collections: FilesResponse['collections'] = {};
  for (const [v, c] of catalog.collections)
    collections[v] = { label: c.label, roles: [...c.roles] };
  return {
    views: [OVERVIEW, ...catalog.collections.keys()],
    collections,
    roots: roots(project),
    files,
    warnings: [...(warningsOf.get('') ?? []), ...layout.warnings],
    relationTypes: relationTypes(project),
    layoutOrphans: layout.orphans,
  };
}

/**
 * Le radici dell'elenco (ADR-012 D3): la cartella delle specifiche e quelle dei formati attivi, senza ripetere una
 * cartella che sta dentro un'altra.
 */
function roots(project: ResolvedProject): string[] {
  const all = [project.content.specRoot, ...project.content.formats.map((f) => f.root)];
  const out: string[] = [];
  for (const r of all) {
    const inside = (o: string) => o === '' || r === o || r.startsWith(`${o}/`);
    if (!out.some(inside)) out.push(r);
  }
  return out.includes('') ? [''] : out;
}

/**
 * I tipi delle relazioni del progetto, citazioni escluse: prima quelli con il nome del loro ruolo, nell'ordine dei
 * ruoli, poi gli altri per nome.
 */
function relationTypes(project: ResolvedProject): FilesResponse['relationTypes'] {
  const order = new Map(RELATION_ROLES.map((t, i) => [t, i]));
  const rank = (r: { type: string; role: string }) =>
    r.type === r.role ? (order.get(r.role as never) ?? order.size) : order.size;
  const types = new Map<string, FilesResponse['relationTypes'][number]>();
  for (const r of project.relations) {
    if (r.type !== CITATION_KIND.type)
      types.set(r.type, {
        type: r.type,
        label: r.label,
        ...(r.names ? { names: r.names } : {}),
        role: r.role,
      });
  }
  return [...types.values()].sort(
    (a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, 'it'),
  );
}
