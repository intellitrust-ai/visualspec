import type { ViewId, ViewOptions } from '@visualspec/protocol';
import { definedIn, type Element, type Relation, type ResolvedProject } from '../model/types';
import { structureOf } from './structure';

/** La vista d'insieme (Requisito 3): la vista della cartella del formato, con tutti gli elementi che non sono parti. */
export const OVERVIEW: ViewId = 'all';

const DIR = 'dir:';
const DOC = 'doc:';

/** Un documento del formato come contenitore (ADR-012 D5). */
export interface DocumentInfo {
  /** Gli elementi che definisce e che valgono (non i duplicati scartati), in ordine di lettura. */
  defined: Element[];
  /**
   * I suoi elementi principali: quelli che non sono parti né contenuti da un altro elemento del documento (un
   * requisito con i suoi figli, un ADR con le sue decisioni).
   */
  main: Element[];
  /** Le relazioni scritte nel documento per elementi di altri documenti (le delta di una change di OpenSpec). */
  written: Relation[];
  /**
   * I contenitori, definiti in altri documenti, delle parti che il documento definisce da solo (la change delle
   * decisioni di `design.md`): nella vista del documento si mostrano con le loro parti, senza le loro relazioni.
   */
  context: Element[];
  /**
   * La vista del documento (`doc:<percorso>`), se ne ha una: più elementi principali, relazioni scritte, oppure solo
   * parti di un elemento di un altro documento.
   */
  ownView?: ViewId;
  /**
   * La vista grafica del documento: la sua, quella del suo elemento, o quella della cartella che è un elemento. Con
   * `document` è quella del selettore Grafo / Documento, e il documento si apre nella vista documento.
   */
  view?: ViewId;
  /**
   * Il documento si apre nella vista documento: non definisce elementi, oppure solo l'elemento della cartella in cui
   * sta (la proposta di una change), il cui grafo si apre dalla cartella.
   */
  document?: boolean;
  /** La cartella più vicina che contiene il documento ed è un elemento (la change di una delta). */
  folder?: Element;
}

/**
 * I contenitori del progetto (ADR-012 D2, D5): le cartelle della cartella del formato, i documenti e gli elementi, con
 * le loro viste. Sono uguali in ogni formato: li ricava la pipeline dai percorsi, dal contenitore di ogni elemento
 * (`parent`), dalle cartelle che sono elementi (`folder`) e dalla struttura della descrizione.
 */
export interface Containers {
  /** La cartella del formato, relativa al progetto (`''` è il progetto stesso). */
  root: string;
  /** Le cartelle con una vista, relative al progetto, in ordine di percorso: la loro, o quella dell'elemento che sono. */
  folders: ReadonlyMap<string, ViewId>;
  /** Gli elementi che sono cartelle, per cartella. */
  folderElements: ReadonlyMap<string, Element>;
  /** I documenti del formato, per percorso. */
  documents: ReadonlyMap<string, DocumentInfo>;
  /** Tutte le viste dei contenitori elencati, nell'ordine dell'elenco dei file. */
  ids: readonly ViewId[];
  /** Gli elementi che hanno un nodo interno nella vista; `undefined` se la vista non esiste. */
  internal(id: ViewId, options: ViewOptions): ReadonlySet<string> | undefined;
  /**
   * La vista che apre il nodo esterno di un elemento (Requisito 4): quella dell'elemento più esterno che lo contiene,
   * in cui l'elemento è interno.
   */
  viewOf(e: Element): ViewId;
  /** La vista che apre il documento `path`, per un nodo che rappresenta relazioni scritte lì (ADR-012 D5). */
  documentView(path: string): ViewId | undefined;
  /** Gli elementi di contesto di una vista: i contenitori delle parti di `design.md`, senza le loro relazioni. */
  contextOf(id: ViewId): ReadonlySet<string>;
}

const cache = new WeakMap<ResolvedProject, Containers>();

export function containersOf(project: ResolvedProject): Containers {
  let c = cache.get(project);
  if (!c) cache.set(project, (c = build(project)));
  return c;
}

/** Il percorso dentro la cartella `folder` (`''` è la cartella del progetto), oppure la cartella stessa. */
const within = (path: string, folder: string) =>
  folder === '' || path === folder || path.startsWith(`${folder}/`);

const parentFolder = (path: string) => {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
};

function build(project: ResolvedProject): Containers {
  const { elements } = project;
  const structure = structureOf(project);
  // Senza formato (il progetto che aspetta la scelta) non ci sono viste.
  const format = project.content.format;
  const root = format?.root ?? project.content.specRoot;
  // Il percorso negli identificatori delle viste, relativo alla cartella del formato, con gli spazi e gli altri caratteri
  // speciali codificati come in un indirizzo: il file di layout separa i campi con gli spazi (ADR-001 D2).
  const relative = (path: string) => encodeURI(root === '' ? path : path.slice(root.length + 1));

  // L'elemento più esterno che contiene ciascun elemento: ne decide la cartella e la vista che apre.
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
  /** Dove sta un elemento, per le viste delle cartelle: la cartella o il documento del suo elemento più esterno. */
  const placeOf = (e: Element) => {
    const t = topOf(e);
    return t.folder ?? t.path;
  };

  const folderElements = new Map<string, Element>();
  for (const e of elements.values()) if (e.folder !== undefined) folderElements.set(e.folder, e);
  /** La cartella più vicina che contiene `path` ed è un elemento. */
  const enclosing = (path: string): Element | undefined => {
    for (let f = parentFolder(path); within(f, root) && f !== root; f = parentFolder(f)) {
      const e = folderElements.get(f);
      if (e) return e;
      if (f === '') break;
    }
    return undefined;
  };

  // I documenti del formato, con i loro elementi e le relazioni scritte per elementi di altri documenti.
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
  const documents = new Map<string, DocumentInfo>();
  for (const f of project.content.files) {
    if (!f.format) continue;
    const defined = byPath.get(f.path) ?? [];
    const ids = new Set(defined.map((e) => e.id));
    const main = defined.filter(
      (e) => !structure.isPart(e) && !(e.parent !== undefined && ids.has(e.parent)),
    );
    const written = (writtenIn.get(f.path) ?? []).filter((r) => !ids.has(r.from));
    // Solo parti di elementi di altri documenti: i loro contenitori fanno da contesto. Non se il documento aveva un
    // elemento principale, scartato come duplicato (un ADR ripetuto, con una decisione che l'altro non ha).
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
    if (written.length || main.length > 1 || context.length) info.ownView = DOC + relative(f.path);
    const view = info.ownView ?? main[0]?.id ?? folder?.id;
    if (view !== undefined) info.view = view;
    // Senza una vista propria, un documento senza elementi, o con il solo elemento della sua cartella, è un testo.
    const onlyFolder = defined.length === 1 && main[0] !== undefined && main[0] === folder;
    if (!info.ownView && (!defined.length || onlyFolder)) info.document = true;
    documents.set(f.path, info);
  }

  // Le cartelle con elementi, e quelle che sono elementi; la cartella del formato è la vista d'insieme.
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

  // Gli elementi di un contenitore, con quelli che contengono a ogni livello.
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
    // Una parte segue il suo contenitore.
    for (const e of elements.values()) {
      if (structure.isPart(e) && set.has(e.parent)) set.add(e.id);
    }
    return set;
  };

  const internal = (id: ViewId, options: ViewOptions): Set<string> | undefined => {
    // Senza formato (il progetto che aspetta la scelta) la vista d'insieme è vuota, e non ci sono altre viste.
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
      // Gli elementi del documento, e quelli a cui vanno le relazioni che vi sono scritte; da cui partono sono esterni.
      // Un elemento che è una cartella sta nella sua cartella, non nel documento che lo descrive: la delta che crea
      // una capability mostra i requisiti che aggiunge, non la capability con i suoi.
      const own = d.defined.filter((e) => e.folder === undefined).map((e) => e.id);
      const targets = d.written.map((r) => r.to);
      if (d.context.length) return new Set([...own, ...d.context.map((e) => e.id)]);
      return d.written.length
        ? new Set([...own, ...targets])
        : withDescendants([...own, ...targets]);
    }
    // Un elemento con ciò che contiene; una parte non ha una vista propria: esiste solo nel suo contenitore.
    const e = elements.get(id);
    return e && !structure.isPart(e) ? withDescendants([id]) : undefined;
  };

  // Le viste nell'ordine dell'elenco dei file: la vista d'insieme, le cartelle, poi i documenti e i loro elementi.
  const ids = new Set<ViewId>(format ? [OVERVIEW] : []);
  if (format) {
    for (const v of folders.values()) ids.add(v);
    for (const d of documents.values()) {
      if (d.view !== undefined) ids.add(d.view);
      // Gli elementi principali di un documento che ne ha più di uno si elencano sotto il documento.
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
