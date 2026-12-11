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
 * The file list on the left (Requirement 4; ADR-012 D5): all the markdown documents and diagram files of the format
 * folder, with each document's main element, the main elements of a document that has more than one, the view each
 * document opens, the folders with a view and each file's warnings (Requirement 14). The warnings of
 * `visualspec.layout`, which is not in the list, are among the project's, with their path, together with the other
 * warnings that do not come from documents (e.g. a folder that could not be watched). The number of orphan layout
 * entries is computed by the caller (`layoutOrphans`), which can remember it until layout and project change.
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
    const doc = documents.get(f.path);
    const kind = f.format ? 'document' : f.kind === 'diagram' ? 'diagram' : 'markdown';
    const file: FileEntry = { path: f.path, kind, warnings: warningsOf.get(f.path) ?? [] };
    const info = containers.documents.get(f.path);
    if (info) {
      const { main, folder } = info;
      const single = !info.ownView && main.length === 1 ? main[0] : undefined;
      // The type of the main element; for a document of relations or without elements, that of the folder that is an
      // element (a delta and the design are files of the change), otherwise that of the first element.
      const type =
        single?.type ??
        folder?.type ??
        main[0]?.type ??
        (doc?.elements[0] ? doc.elements[0].type : undefined);
      if (type) file.type = type;
      // The file's main element, discarded as a duplicate, does not count for the file but gives its title; the parts
      // of an element of another document (the decisions of design.md) do not give it, nor does an element contained
      // by one of another document (a requirement of a delta).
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
  // The folders with a view that the list shows, that is those holding files.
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
 * The types of the project's relations, citations excluded: first those the format recognises, in the order of its
 * description, then the others by name.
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
