import type { FileElement, FileEntry, FilesResponse } from '@visualspec/protocol';
import type { Element } from '../read/types';
import type { ResolvedProject } from '../resolve/types';
import { COLLECTION_VIEWS, viewIds, viewOf } from './views';

/**
 * L'elenco dei file a sinistra (Requisito 4): tutti i documenti markdown e i file di diagramma della cartella delle
 * specifiche, con numero, titolo e stato dei file di requisito, di ADR e di piano, gli ADR di `decisions.md` e gli
 * avvisi di ogni file (Requisito 14).
 */
export function fileList(project: ResolvedProject): FilesResponse {
  const documents = new Map(project.read.documents.map((d) => [d.path, d]));
  const warningsOf = new Map<string, FileEntry['warnings']>();
  for (const w of project.warnings) {
    const list = warningsOf.get(w.path) ?? [];
    list.push(w);
    warningsOf.set(w.path, list);
  }
  // Un elemento vale per il file solo se non è un duplicato scartato (Requisiti 1.3, 2.1, 17).
  const winning = (e: Element) => project.elements.get(e.id) === e;
  const entry = (e: Element): FileElement => ({
    id: e.id,
    title: e.title,
    ...('status' in e && e.status ? { status: e.status } : {}),
    view: viewOf(project, e),
    line: e.line,
  });

  const files: FileEntry[] = [];
  for (const f of project.read.files) {
    if (f.kind === 'layout') continue;
    const doc = documents.get(f.path);
    const file: FileEntry = { path: f.path, kind: f.kind, warnings: warningsOf.get(f.path) ?? [] };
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
  return {
    views: viewIds(project).filter((v) => COLLECTION_VIEWS.includes(v)),
    files,
    warnings: warningsOf.get('') ?? [],
  };
}
