import type { View, ViewId, ViewLink, ViewNode, ViewOptions } from '@visualspec/protocol';
import type {
  Collection,
  FileView,
  FormatAdapter,
  Representative,
  ViewCatalog,
} from '../formats/adapter';
import {
  CONTAINMENT_KIND,
  type DocumentContent,
  type Element,
  type FileClaim,
  type Relation,
  type ResolvedProject,
} from '../model/types';
import { adapterAt, adaptersOf } from './adapters';

const CITATION = 'citazione';

/** Una decisione con il suo registro: senza un nodo proprio, il nodo del registro la rappresenta. */
const isDecision = (e: Element): e is Element & { parent: string } =>
  e.role === 'decisione' && e.parent !== undefined;

/** La vista d'insieme (Requisito 3): è della pipeline, con gli elementi di tutti i formati attivi. */
export const OVERVIEW: ViewId = 'all';

/** Le viste di tutti i formati attivi di un progetto (ADR-012 D3). */
export interface ProjectCatalog {
  /** Tutte le viste, nell'ordine dell'elenco dei file: la vista d'insieme, le viste di raccolta, le altre. */
  ids: readonly ViewId[];
  /** Le viste di raccolta dei formati, nell'ordine. */
  collections: ReadonlyMap<ViewId, Collection>;
  internal(id: ViewId, options: ViewOptions): ReadonlySet<string> | undefined;
  viewOf(e: Element): ViewId;
  represent(view: ViewId, e: Element): Representative | undefined;
  file(document: DocumentContent | undefined, claim: FileClaim): FileView;
}

/** Le viste di ciascun progetto, calcolate una volta. */
const catalogs = new WeakMap<ResolvedProject, ProjectCatalog>();

export function catalogOf(project: ResolvedProject): ProjectCatalog {
  let catalog = catalogs.get(project);
  if (!catalog) catalogs.set(project, (catalog = compose(project)));
  return catalog;
}

/**
 * Le viste dei formati attivi riunite: ogni adattatore vede solo i suoi elementi e i suoi file, così le sue viste non
 * comprendono quelli di un altro formato; la vista d'insieme è generica, per ruolo (ADR-015 D4).
 */
function compose(project: ResolvedProject): ProjectCatalog {
  const adapters = adaptersOf(project);
  const ownerOf = (e: Element) => adapterAt(project, e.path);
  const parts: { adapter: FormatAdapter; catalog: ViewCatalog }[] = adapters.map((adapter) => {
    const elements = new Map([...project.elements].filter(([, e]) => ownerOf(e) === adapter));
    const files = project.content.files.filter((f) => f.format === adapter.id);
    const own: ResolvedProject = {
      ...project,
      elements,
      content: { ...project.content, files, elements },
    };
    return { adapter, catalog: adapter.views(own) };
  });
  const collections = new Map<ViewId, Collection>();
  for (const { catalog } of parts) for (const [v, c] of catalog.collections) collections.set(v, c);
  const ids = [
    OVERVIEW,
    ...collections.keys(),
    ...parts.flatMap(({ catalog }) => catalog.ids.filter((v) => !collections.has(v))),
  ];
  const catalogFor = (e: Element) => parts.find((p) => p.adapter === ownerOf(e))?.catalog;
  // Il catalogo che dichiara una vista, e che quindi decide come vi si rappresentano gli elementi esterni.
  const declaring = new Map<ViewId, ViewCatalog>();
  for (const { catalog } of parts) for (const v of catalog.ids) declaring.set(v, catalog);

  const overview = (options: ViewOptions): Set<string> => {
    const without = new Set(options.without ?? []);
    const set = new Set<string>();
    for (const e of project.elements.values()) {
      if (e.role !== 'decisione' && !without.has(e.role)) set.add(e.id);
    }
    // Una decisione segue il suo contenitore.
    for (const e of project.elements.values()) {
      if (isDecision(e) && set.has(e.parent)) set.add(e.id);
    }
    return set;
  };

  return {
    ids,
    collections,
    internal: (id, options) => {
      if (id === OVERVIEW) return overview(options);
      for (const { catalog } of parts) {
        const found = catalog.internal(id, options);
        if (found) return found;
      }
      return undefined;
    },
    viewOf: (e) => catalogFor(e)?.viewOf(e) ?? e.id,
    represent: (view, e) => declaring.get(view)?.represent?.(view, e),
    file: (document, claim) => {
      const part = parts.find((p) => p.adapter.id === claim.format);
      return part ? part.catalog.file(document, claim) : {};
    },
  };
}

/** Le viste grafiche del progetto (model.md, sezione 5), nell'ordine dell'elenco dei file (Requisito 4). */
export const viewIds = (project: ResolvedProject): ViewId[] => [...catalogOf(project).ids];

/**
 * Come si nomina un elemento fuori dal suo nodo (nel dettaglio di un altro elemento, tra i risultati della ricerca):
 * l'intestazione, preceduta da quella del contenitore per una decisione, che da sola non dice di quale registro o
 * cambiamento è (`ADR-004/D2`, `add-2fa/D1`).
 */
export function shownName(project: ResolvedProject, e: Element): string {
  const parent = isDecision(e) ? project.elements.get(e.parent) : undefined;
  return parent ? `${parent.header}/${e.header}` : e.header;
}

/** La vista del documento che contiene un elemento: quella che si apre dal suo nodo esterno (Requisito 4). */
export const viewOf = (project: ResolvedProject, e: Element): ViewId =>
  catalogOf(project).viewOf(e);

/**
 * Proietta il progetto risolto su una vista (model.md, sezione 5): nodi interni ed esterni, collegamenti uniti per
 * tipo e contenimenti. `undefined` se la vista non esiste.
 */
export function projectView(
  project: ResolvedProject,
  id: ViewId,
  options: ViewOptions = {},
): View | undefined {
  const catalog = catalogOf(project);
  const internal = catalog.internal(id, options);
  if (!internal) return undefined;
  const overview = id === 'all';
  const { elements } = project;

  // Il nodo che rappresenta un elemento nella vista, e la decisione che il nodo del suo registro rappresenta: una
  // decisione senza nodo proprio (esterna, o nella vista d'insieme) è rappresentata dal suo registro, un altro
  // elemento esterno dal nodo che l'adattatore sceglie, se ne sceglie uno (ADR-015 D4), con la vista che quel nodo apre.
  // Un nodo interno non rappresenta altri elementi: il collegamento andrebbe verso il loro contenitore, che è nella vista.
  const nodeFor = (eid: string): { node: string; decision?: string; view?: ViewId } | undefined => {
    const e = elements.get(eid)!;
    if (internal.has(eid) && !(overview && isDecision(e))) return { node: eid };
    if (isDecision(e)) {
      if (overview && !internal.has(e.parent)) return undefined;
      return { node: e.parent, decision: eid };
    }
    if (overview) return undefined;
    const rep = catalog.represent(id, e);
    return rep && elements.has(rep.node) && !internal.has(rep.node) ? rep : { node: eid };
  };

  const nodes = new Map<string, ViewNode>();
  // Gli elementi di cui ogni nodo esterno tiene il posto: il suo, le decisioni del registro, quelli che rappresenta.
  const standsFor = new Map<string, Set<string>>();
  // La vista scelta dall'adattatore vale anche se il nodo è già entrato per una relazione con l'elemento stesso.
  const addNode = (eid: string, external: boolean, view: ViewId | undefined, element: string) => {
    let n = nodes.get(eid);
    if (!n) {
      n = node(project, catalog, elements.get(eid)!, external);
      nodes.set(eid, n);
      standsFor.set(eid, new Set());
    }
    if (view && n.external) n.view = view;
    standsFor.get(eid)!.add(element);
  };
  for (const eid of internal) {
    if (!(overview && isDecision(elements.get(eid)!))) addNode(eid, false, undefined, eid);
  }

  const links = new Map<string, ViewLink & { relations: Set<Relation>; collapsed: Set<string> }>();
  const addLink = (
    from: string,
    to: string,
    r: Relation,
    decisions: (string | undefined)[],
    collapsed?: string,
  ) => {
    const key = `${from}>${r.type}>${to}`;
    let l = links.get(key);
    if (!l) {
      l = {
        key,
        from,
        to,
        type: r.type,
        label: r.label,
        ...(r.names ? { names: r.names } : {}),
        role: r.role,
        count: 0,
        relations: new Set(),
        collapsed: new Set(),
      };
      links.set(key, l);
    }
    l.relations.add(r);
    for (const d of decisions) {
      if (!d) continue;
      l.decisions ??= [];
      if (!l.decisions.includes(d)) l.decisions.push(d);
    }
    if (collapsed) l.collapsed.add(collapsed);
  };

  for (const r of project.relations) {
    const fromInternal = internal.has(r.from);
    const toInternal = internal.has(r.to);
    if (!fromInternal && !toInternal) continue;
    const a = nodeFor(r.from);
    // Un riferimento `Req-N.*` verso requisiti esterni è raccolto sul nodo di `Req-N` (Requisito 4).
    const root = !toInternal && !overview ? subtreeRoot(r) : undefined;
    const to = root ?? r.to;
    const b = nodeFor(to);
    if (!a || !b || a.node === b.node) continue;
    addNode(a.node, !internal.has(a.node), a.view, r.from);
    addNode(b.node, !internal.has(b.node), b.view, to);
    addLink(a.node, b.node, r, [a.decision, b.decision], root && root !== r.to ? r.to : undefined);
  }

  // Contenimenti: un elemento e il suo contenitore, se hanno entrambi un nodo interno (la gerarchia dei requisiti,
  // un ADR e le sue decisioni).
  const containments: ViewLink[] = [];
  for (const n of nodes.values()) {
    if (n.external) continue;
    const e = elements.get(n.id)!;
    const parent = e.parent;
    if (parent && nodes.has(parent) && !nodes.get(parent)!.external) {
      const key = `${parent}>${CONTAINMENT_KIND.type}>${n.id}`;
      containments.push({
        key,
        from: parent,
        to: n.id,
        ...CONTAINMENT_KIND,
        count: 1,
      });
    }
  }

  let result: ViewLink[] = [...links.values()].map(({ relations, collapsed, ...l }) => ({
    ...l,
    count: relations.size,
    ...(collapsed.size ? { descendants: collapsed.size } : {}),
  }));
  // Prima i filtri: una citazione è nascosta solo da un collegamento tipizzato che resta nella vista.
  result = filterLinks(result, nodes, options);
  result = hideCitationsUnderTypedLinks(result);

  // I nodi esterni rimasti senza collegamenti escono dalla vista (model.md, sezione 5).
  const linked = new Set(result.flatMap((l) => [l.from, l.to]));
  const finalNodes = [...nodes.values()].filter((n) => !n.external || linked.has(n.id));
  // Un nodo esterno è escluso dai filtri sugli elementi solo se lo sono tutti gli elementi di cui tiene il posto: la
  // capability che rappresenta i requisiti toccati da una change resta se almeno uno di loro passa il filtro.
  for (const n of finalNodes) {
    const held = n.external ? standsFor.get(n.id)! : [n.id];
    if (![...held].some((h) => passesElementFilters(elements.get(h)!, options, elements))) {
      n.filteredOut = true;
    }
  }

  return { id, nodes: sortNodes(finalNodes, elements), links: [...containments, ...result] };
}

/** `Req-N` se tutti i riferimenti della relazione vengono da `Req-N.*`, cioè se la relazione nasce solo da lì. */
function subtreeRoot(r: Relation): string | undefined {
  const root = r.sources[0]?.subtree;
  return root && r.sources.every((s) => s.subtree) ? root : undefined;
}

function node(
  project: ResolvedProject,
  catalog: ProjectCatalog,
  e: Element,
  external: boolean,
): ViewNode {
  const n: ViewNode = {
    id: e.id,
    role: e.role,
    formatType: e.formatType,
    header: e.header,
    title: e.title,
    external,
    view: catalog.viewOf(e),
  };
  if (e.summary) n.summary = e.summary;
  if (e.status) n.status = e.status;
  if (e.priority) n.priority = e.priority;
  if (e.progress) n.progress = e.progress;
  // Le decisioni contenute: sempre per un registro, per un cambiamento se ne ha (le decisioni di design di una change).
  if (e.role === 'registro' || e.role === 'cambiamento') {
    const decisions = (project.children.get(e.id) ?? []).filter(
      (c) => project.elements.get(c)?.role === 'decisione',
    ).length;
    if (decisions || e.role === 'registro') n.decisions = decisions;
  }
  if (project.superseded.has(e.id)) n.superseded = true;
  return n;
}

/**
 * Tra due nodi, un collegamento tipizzato nasconde la citazione, in qualunque direzione (Requisito 9.2). Il
 * confronto è tra i nodi, non tra gli elementi che rappresentano (model.md, sezione 5).
 */
function hideCitationsUnderTypedLinks(links: ViewLink[]): ViewLink[] {
  const pair = (l: ViewLink) => [l.from, l.to].sort().join('\n');
  const typed = new Set(links.filter((l) => l.type !== CITATION).map(pair));
  return links.filter((l) => l.type !== CITATION || !typed.has(pair(l)));
}

/** Filtri sui collegamenti (Requisito 11; model.md, sezione 5). */
function filterLinks(
  links: ViewLink[],
  nodes: Map<string, ViewNode>,
  options: ViewOptions,
): ViewLink[] {
  const { citations = false, external = true, incoming = true, relationTypes } = options;
  const types = relationTypes ? new Set(relationTypes) : undefined;
  const hidden = new Set(options.hiddenRelationTypes);
  const ext = (id: string) => nodes.get(id)!.external;
  return links.filter(
    (l) =>
      (citations || l.type !== CITATION) &&
      (!types || types.has(l.type)) &&
      !hidden.has(l.type) &&
      (external || (!ext(l.from) && !ext(l.to))) &&
      (incoming || !ext(l.from)),
  );
}

/**
 * Filtri sugli elementi (Requisito 11): il tipo è il ruolo (ADR-012 D2); per il tipo e per lo stato una decisione
 * vale come il suo registro; la priorità riguarda solo i requisiti. `nessuna` e `nessuno` scelgono gli elementi
 * senza un valore riconosciuto.
 */
function passesElementFilters(e: Element, o: ViewOptions, elements: Map<string, Element>): boolean {
  const owner = isDecision(e) ? elements.get(e.parent) : e;
  if (!owner || owner.role === 'decisione') return true;
  if (o.kinds && !o.kinds.includes(owner.role)) return false;
  if (o.priorities && owner.role === 'requisito') {
    if (!o.priorities.includes(owner.priority ?? 'nessuna')) return false;
  }
  if (o.statuses && !o.statuses.includes(owner.status ?? 'nessuno')) return false;
  return true;
}

/** Prima i nodi interni, poi quelli esterni, ciascuno nell'ordine di lettura degli elementi. */
function sortNodes(nodes: ViewNode[], elements: Map<string, Element>): ViewNode[] {
  const order = new Map([...elements.keys()].map((k, i) => [k, i]));
  return nodes.sort(
    (a, b) => Number(a.external) - Number(b.external) || order.get(a.id)! - order.get(b.id)!,
  );
}
