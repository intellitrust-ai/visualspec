import type { ViewId, ViewOptions } from '@visualspec/protocol';
import { definedIn, type Element, type Relation, type ResolvedProject } from '../model/types';
import { structureOf } from './structure';

/** The overview (Requirement 3): the view of the format folder, with all the elements that are not parts. */
export const OVERVIEW: ViewId = 'all';

const DIR = 'dir:';
const DOC = 'doc:';

/** A document of the format as a container (ADR-012 D5). */
export interface DocumentInfo {
  /** The elements it defines that count (not the discarded duplicates), in reading order. */
  defined: Element[];
  /**
   * Its main elements: those that are neither parts nor contained by another element of the document (a requirement
   * with its children, an ADR with its decisions).
   */
  main: Element[];
  /** The relations written in the document for elements of other documents (the deltas of an OpenSpec change). */
  written: Relation[];
  /**
   * The containers, defined in other documents, of the parts the document defines on its own (the change of the
   * decisions of `design.md`): in the document's view they are shown with their parts, without their relations.
   */
  context: Element[];
  /**
   * The view of the document (`doc:<path>`), if it has one: several main elements, written relations, or only parts of
   * an element of another document.
   */
  ownView?: ViewId;
  /**
   * The graph view of the document: its own, its element's, or that of the folder that is an element. With `document`
   * it is the one of the Graph / Document switch, and the document opens in the document view.
   */
  view?: ViewId;
  /**
   * The document opens in the document view: it defines no elements, or only the element of the folder it is in (a
   * change's proposal), whose graph opens from the folder.
   */
  document?: boolean;
  /** The nearest folder that holds the document and is an element (the change of a delta). */
  folder?: Element;
}

/**
 * The project's containers (ADR-012 D2, D5): the folders of the format folder, the documents and the elements, with
 * their views. They are the same in every format: the pipeline derives them from the paths, from each element's
 * container (`parent`), from the folders that are elements (`folder`) and from the description's structure.
 */
export interface Containers {
  /** The format folder, relative to the project (`''` is the project itself). */
  root: string;
  /** The folders with a view, relative to the project, in path order: their own, or that of the element they are. */
  folders: ReadonlyMap<string, ViewId>;
  /** The elements that are folders, by folder. */
  folderElements: ReadonlyMap<string, Element>;
  /** The format's documents, by path. */
  documents: ReadonlyMap<string, DocumentInfo>;
  /** All the views of the listed containers, in the order of the file list. */
  ids: readonly ViewId[];
  /** The elements that have an internal node in the view; `undefined` if the view does not exist. */
  internal(id: ViewId, options: ViewOptions): ReadonlySet<string> | undefined;
  /**
   * The view an element's external node opens (Requirement 4): that of the outermost element containing it, in which
   * the element is internal.
   */
  viewOf(e: Element): ViewId;
  /** The view that opens document `path`, for a node that represents relations written there (ADR-012 D5). */
  documentView(path: string): ViewId | undefined;
  /** The context elements of a view: the containers of the parts of `design.md`, without their relations. */
  contextOf(id: ViewId): ReadonlySet<string>;
}

const cache = new WeakMap<ResolvedProject, Containers>();

export function containersOf(project: ResolvedProject): Containers {
  let c = cache.get(project);
  if (!c) cache.set(project, (c = build(project)));
  return c;
}

/** The path inside folder `folder` (`''` is the project folder), or the folder itself. */
const within = (path: string, folder: string) =>
  folder === '' || path === folder || path.startsWith(`${folder}/`);

const parentFolder = (path: string) => {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
};

function build(project: ResolvedProject): Containers {
  const { elements } = project;
  const structure = structureOf(project);
  // Without a format (the project waiting for the choice) there are no views.
  const format = project.content.format;
  const root = format?.root ?? project.content.specRoot;
  // The path in view identifiers, relative to the format folder, with spaces and other special characters encoded as
  // in a URL: the layout file separates fields with spaces (ADR-001 D2).
  const relative = (path: string) => encodeURI(root === '' ? path : path.slice(root.length + 1));

  // The outermost element containing each element: it decides its folder and the view it opens.
  const tops = new Map<string, Element>();
  const topOf = (e: Element): Element => {
    let t = tops.get(e.id);
    if (t) return t;
    t = e;
    const seen = new Set([e.id]);
    while (t.parent !== undefined) {
      const p = elements.get(t.parent);
      if (!p || seen.has(p.id)) break;
      seen.add(p.id);
      t = p;
    }
    tops.set(e.id, t);
    return t;
  };
  /** Where an element is, for folder views: the folder or the document of its outermost element. */
  const placeOf = (e: Element) => {
    const t = topOf(e);
    return t.folder ?? t.path;
  };

  const folderElements = new Map<string, Element>();
  for (const e of elements.values()) if (e.folder !== undefined) folderElements.set(e.folder, e);
  /** The nearest folder that holds `path` and is an element. */
  const enclosing = (path: string): Element | undefined => {
    for (let f = parentFolder(path); within(f, root) && f !== root; f = parentFolder(f)) {
      const e = folderElements.get(f);
      if (e) return e;
      if (f === '') break;
    }
    return undefined;
  };

  // The format's documents, with their elements and the relations written for elements of other documents.
  const byPath = new Map<string, Element[]>();
  for (const e of elements.values()) {
    if (e.undefinedInPath) continue;
    const list = byPath.get(e.path) ?? [];
    list.push(e);
    byPath.set(e.path, list);
  }
  const writtenIn = new Map<string, Relation[]>();
  for (const r of project.relations) {
    const from = elements.get(r.from)!;
    for (const path of new Set(r.sources.map((s) => s.path))) {
      if (path === definedIn(from)) continue;
      const list = writtenIn.get(path) ?? [];
      list.push(r);
      writtenIn.set(path, list);
    }
  }
  const read = new Map(project.content.documents.map((d) => [d.path, d]));
  const relationsOf = new Map<string, Relation[]>();
  for (const r of project.relations) {
    for (const id of new Set([r.from, r.to])) {
      const list = relationsOf.get(id) ?? [];
      list.push(r);
      relationsOf.set(id, list);
    }
  }
  /**
   * The view of a document with only parts of container `c` would be the container's own: `c` has no relations, and
   * the document defines (`ids`) all the elements it contains (the design of an archived OpenSpec change).
   * Containment is not a relation: it is in `children`.
   */
  const sameAsContainer = (c: Element, ids: Set<string>) =>
    !relationsOf.get(c.id)?.length && (project.children.get(c.id) ?? []).every((id) => ids.has(id));
  const documents = new Map<string, DocumentInfo>();
  for (const f of project.content.files) {
    if (!f.format) continue;
    const defined = byPath.get(f.path) ?? [];
    const ids = new Set(defined.map((e) => e.id));
    const main = defined.filter(
      (e) => !structure.isPart(e) && !(e.parent !== undefined && ids.has(e.parent)),
    );
    const written = (writtenIn.get(f.path) ?? []).filter((r) => !ids.has(r.from));
    // Only parts of elements of other documents: their containers act as context. Not if the document had a main
    // element, discarded as a duplicate (a repeated ADR, with a decision the other does not have).
    const discardedMain = (read.get(f.path)?.elements ?? []).some(
      (e) => elements.get(e.id) !== e && !ids.has(e.id) && e.parent === undefined,
    );
    const context =
      main.length || discardedMain
        ? []
        : [...new Set(defined.filter((e) => structure.isPart(e)).map((e) => e.parent!))]
            .filter((id) => !ids.has(id))
            .map((id) => elements.get(id)!)
            .filter(Boolean);
    const info: DocumentInfo = { defined, main, written, context };
    const folder = enclosing(f.path);
    if (folder) info.folder = folder;
    // A view equal to the container's is not a view of its own: the document is a text, with the container's graph.
    const container =
      context.length === 1 && !written.length && sameAsContainer(context[0]!, ids)
        ? context[0]
        : undefined;
    if (!container && (written.length || main.length > 1 || context.length)) {
      info.ownView = DOC + relative(f.path);
    }
    // A document whose content the format does not read is only a text, without a graph view.
    const view = read.get(f.path)?.textOnly
      ? undefined
      : (info.ownView ?? container?.id ?? main[0]?.id ?? folder?.id);
    if (view !== undefined) info.view = view;
    // Without a view of its own, a document without elements, with only its folder's element, or with only the parts
    // of a container that its view already shows, is a text.
    const onlyFolder = defined.length === 1 && main[0] !== undefined && main[0] === folder;
    if (!info.ownView && (!defined.length || onlyFolder || container)) info.document = true;
    documents.set(f.path, info);
  }

  // The folders with elements, and those that are elements; the format folder is the overview.
  const places = [...elements.values()].map(placeOf);
  const folders = new Map<string, ViewId>();
  const candidates = new Set<string>();
  for (const p of [...places, ...project.content.files.map((f) => f.path)]) {
    for (let f = parentFolder(p); within(f, root) && f !== root; f = parentFolder(f)) {
      candidates.add(f);
      if (f === '') break;
    }
  }
  for (const f of folderElements.keys()) if (within(f, root) && f !== root) candidates.add(f);
  for (const f of [...candidates].sort()) {
    const e = folderElements.get(f);
    if (e) folders.set(f, e.id);
    else if (places.some((p) => p !== f && within(p, f))) folders.set(f, DIR + relative(f));
  }
  const dirs = new Map([...folders].filter(([, v]) => v.startsWith(DIR)).map(([f, v]) => [v, f]));
  const docViews = new Map(
    [...documents].filter(([, d]) => d.ownView).map(([path, d]) => [d.ownView!, path]),
  );

  const viewOf = (e: Element): ViewId => topOf(e).id;

  // The elements of a container, with those they contain at every level.
  const withDescendants = (ids: Iterable<string>): Set<string> => {
    const set = new Set<string>();
    const visit = (id: string) => {
      if (set.has(id)) return;
      set.add(id);
      for (const c of project.children.get(id) ?? []) visit(c);
    };
    for (const id of ids) visit(id);
    return set;
  };

  const overview = (options: ViewOptions): Set<string> => {
    const without = new Set(options.without ?? []);
    const set = new Set<string>();
    for (const e of elements.values()) {
      if (!structure.isPart(e) && !without.has(e.type)) set.add(e.id);
    }
    // A part follows its container.
    for (const e of elements.values()) {
      if (structure.isPart(e) && set.has(e.parent)) set.add(e.id);
    }
    return set;
  };

  const internal = (id: ViewId, options: ViewOptions): Set<string> | undefined => {
    // Without a format (the project waiting for the choice) the overview is empty, and there are no other views.
    if (id === OVERVIEW) return format ? overview(options) : new Set();
    if (!format) return undefined;
    const dir = dirs.get(id);
    if (dir !== undefined) {
      return new Set(
        [...elements.values()].filter((e) => within(placeOf(e), dir)).map((e) => e.id),
      );
    }
    const doc = docViews.get(id);
    if (doc !== undefined) {
      const d = documents.get(doc)!;
      // The document's elements, and those the relations written in it go to; those they start from are external.
      // An element that is a folder sits in its folder, not in the document describing it: the delta creating a
      // capability shows the requirements it adds, not the capability with its own.
      const own = d.defined.filter((e) => e.folder === undefined).map((e) => e.id);
      const targets = d.written.map((r) => r.to);
      if (d.context.length) return new Set([...own, ...d.context.map((e) => e.id)]);
      return d.written.length
        ? new Set([...own, ...targets])
        : withDescendants([...own, ...targets]);
    }
    // An element with what it contains; a part has no view of its own: it exists only in its container.
    const e = elements.get(id);
    return e && !structure.isPart(e) ? withDescendants([id]) : undefined;
  };

  // The views in the order of the file list: the overview, the folders, then the documents and their elements.
  const ids = new Set<ViewId>(format ? [OVERVIEW] : []);
  if (format) {
    for (const v of folders.values()) ids.add(v);
    for (const d of documents.values()) {
      if (d.view !== undefined) ids.add(d.view);
      // The main elements of a document that has more than one are listed under the document.
      if (d.ownView && d.main.length > 1) for (const e of d.main) ids.add(e.id);
    }
  }

  return {
    root,
    folders,
    folderElements,
    documents,
    ids: [...ids],
    internal,
    viewOf,
    documentView: (path) => documents.get(path)?.view,
    contextOf: (id) => {
      const doc = docViews.get(id);
      return new Set(doc === undefined ? [] : documents.get(doc)!.context.map((e) => e.id));
    },
  };
}
