import type { View, ViewId, ViewLink, ViewNode, ViewOptions } from '@visualspec/protocol';
import type { Collection, FileView, Representative, ViewCatalog } from '../formats/adapter';
import {
  CONTAINMENT_KIND,
  statusOf,
  type DocumentContent,
  type Element,
  type FileClaim,
  type Relation,
  type ResolvedProject,
} from '../model/types';
import { adapterOf } from './adapters';
import { structureOf } from './structure';

const CITATION = 'citation';

/** La vista d'insieme (Requisito 3): è della pipeline, con tutti gli elementi del progetto che non sono parti. */
export const OVERVIEW: ViewId = 'all';

/** Le viste del formato del progetto (ADR-012 D4). */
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
  if (!catalog) catalogs.set(project, (catalog = buildCatalog(project)));
  return catalog;
}

/** Un formato senza viste: il progetto che aspetta la scelta del formato. */
const NO_VIEWS: ViewCatalog = {
  ids: [],
  collections: new Map(),
  internal: () => undefined,
  viewOf: (e) => e.id,
  file: () => ({}),
};

/** Le viste del formato del progetto, con la vista d'insieme, che è generica, per ruolo (ADR-015 D4). */
function buildCatalog(project: ResolvedProject): ProjectCatalog {
  const catalog = adapterOf(project)?.views(project) ?? NO_VIEWS;
  const collections = catalog.collections;
  const ids = [OVERVIEW, ...collections.keys(), ...catalog.ids.filter((v) => !collections.has(v))];

  const structure = structureOf(project);
  const overview = (options: ViewOptions): Set<string> => {
    const without = new Set(options.without ?? []);
    const set = new Set<string>();
    for (const e of project.elements.values()) {
      if (!structure.isPart(e) && !without.has(e.type)) set.add(e.id);
    }
    // Una parte segue il suo contenitore.
    for (const e of project.elements.values()) {
      if (structure.isPart(e) && set.has(e.parent)) set.add(e.id);
    }
    return set;
  };

  return {
    ids,
    collections,
    internal: (id, options) =>
      id === OVERVIEW ? overview(options) : catalog.internal(id, options),
    viewOf: (e) => catalog.viewOf(e),
    represent: (view, e) => catalog.represent?.(view, e),
    file: (document, claim) => (claim.format ? catalog.file(document, claim) : {}),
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
  const parent = structureOf(project).isPart(e) ? project.elements.get(e.parent) : undefined;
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
  const structure = structureOf(project);
  const isPart = (e: Element) => structure.isPart(e);

  // Il nodo che rappresenta un elemento nella vista, e la parte che il nodo del suo contenitore rappresenta: una
  // parte senza nodo proprio (esterna, o nella vista d'insieme) è rappresentata dal suo contenitore, un altro
  // elemento esterno dal nodo che l'adattatore sceglie, se ne sceglie uno (ADR-015 D4), con la vista che quel nodo apre.
  // Un nodo interno non rappresenta altri elementi: il collegamento andrebbe verso il loro contenitore, che è nella vista.
  const nodeFor = (eid: string): { node: string; part?: string; view?: ViewId } | undefined => {
    const e = elements.get(eid)!;
    if (internal.has(eid) && !(overview && isPart(e))) return { node: eid };
    if (structure.isPart(e)) {
      if (overview && !internal.has(e.parent)) return undefined;
      return { node: e.parent, part: eid };
    }
    if (overview) return undefined;
    const rep = catalog.represent(id, e);
    return rep && elements.has(rep.node) && !internal.has(rep.node) ? rep : { node: eid };
  };

  const nodes = new Map<string, ViewNode>();
  // Gli elementi di cui ogni nodo esterno tiene il posto: il suo, le sue parti, quelli che rappresenta.
  const standsFor = new Map<string, Set<string>>();
  // La vista scelta dall'adattatore vale anche se il nodo è già entrato per una relazione con l'elemento stesso.
  const addNode = (eid: string, external: boolean, view: ViewId | undefined, element: string) => {
    let n = nodes.get(eid);
    if (!n) {
      n = node(project, catalog, elements.get(eid)!, external, structure);
      nodes.set(eid, n);
      standsFor.set(eid, new Set());
    }
    if (view && n.external) n.view = view;
    standsFor.get(eid)!.add(element);
  };
  for (const eid of internal) {
    if (!(overview && isPart(elements.get(eid)!))) addNode(eid, false, undefined, eid);
  }

  const links = new Map<
    string,
    ViewLink & { relations: Set<Relation>; collapsed: Set<string>; partIds: Set<string> }
  >();
  const addLink = (
    from: string,
    to: string,
    r: Relation,
    parts: (string | undefined)[],
    collapsed?: string,
  ) => {
    const key = `${from}>${r.type}>${to}`;
    let l = links.get(key);
    if (!l) {
      l = {
        key,
        from,
        to,
        kind: r.kind,
        type: r.type,
        ...(r.label !== undefined ? { label: r.label } : {}),
        count: 0,
        relations: new Set(),
        collapsed: new Set(),
        partIds: new Set(),
      };
      links.set(key, l);
    }
    l.relations.add(r);
    for (const d of parts) if (d) l.partIds.add(d);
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
    addLink(a.node, b.node, r, [a.part, b.part], root && root !== r.to ? r.to : undefined);
  }

  // Contenimenti: un elemento e il suo contenitore, se hanno entrambi un nodo interno (la gerarchia dei requisiti,
  // un ADR e le sue parti).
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

  let result: ViewLink[] = [...links.values()].map(({ relations, collapsed, partIds, ...l }) => ({
    ...l,
    count: relations.size,
    ...(partIds.size ? { parts: [...partIds].map((p) => elements.get(p)!.header) } : {}),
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
    if (![...held].some((h) => passesElementFilters(project, elements.get(h)!, options))) {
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
  structure: ReturnType<typeof structureOf>,
): ViewNode {
  const n: ViewNode = {
    id: e.id,
    type: e.type,
    header: e.header,
    title: e.title,
    external,
    view: catalog.viewOf(e),
  };
  if (structure.isPart(e)) n.part = true;
  if (e.summary) n.summary = e.summary;
  const status = statusOf(project, e);
  if (status) n.status = status;
  if (e.values && Object.keys(e.values).length) n.values = { ...e.values };
  if (e.progress) n.progress = e.progress;
  // Un contenitore di parti ne mostra il numero, anche zero (ADR-012 D3).
  if (structure.hasParts(e.type)) {
    n.parts = (project.children.get(e.id) ?? []).filter((c) =>
      structure.isPart(project.elements.get(c)!),
    ).length;
  }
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
 * Filtri sugli elementi (Requisito 11), con gli identificatori del formato: per il tipo e per lo stato una parte vale
 * come il suo contenitore; un attributo filtra solo i tipi che lo hanno. `none` sceglie gli elementi senza un valore
 * riconosciuto.
 */
function passesElementFilters(project: ResolvedProject, e: Element, o: ViewOptions): boolean {
  const structure = structureOf(project);
  const owner = structure.isPart(e) ? project.elements.get(e.parent) : e;
  if (!owner || structure.isPart(owner)) return true;
  if (o.types && !o.types.includes(owner.type)) return false;
  if (o.statuses && !o.statuses.includes(statusOf(project, owner) ?? 'none')) return false;
  for (const [attribute, values] of Object.entries(o.attributes ?? {})) {
    const a = structure.description?.attributes.find((x) => x.id === attribute);
    if (!a || !a.types.includes(owner.type)) continue;
    if (!values.includes(owner.values?.[attribute] ?? 'none')) return false;
  }
  return true;
}

/** Prima i nodi interni, poi quelli esterni, ciascuno nell'ordine di lettura degli elementi. */
function sortNodes(nodes: ViewNode[], elements: Map<string, Element>): ViewNode[] {
  const order = new Map([...elements.keys()].map((k, i) => [k, i]));
  return nodes.sort(
    (a, b) => Number(a.external) - Number(b.external) || order.get(a.id)! - order.get(b.id)!,
  );
}
