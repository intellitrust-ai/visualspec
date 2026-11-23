import type { View, ViewId, ViewLink, ViewNode, ViewOptions } from '@visualspec/protocol';
import { reqId } from '../formats/architecture-centric/ids';
import type { DiscoveredFile, Element } from '../model/types';
import {
  CITATION,
  CONTAINMENT,
  CONTAINMENT_KIND,
} from '../formats/architecture-centric/relation-types';
import type { Relation, ResolvedProject } from '../model/types';

/**
 * Le viste che riuniscono gli elementi di tutti i file, nell'ordine in cima all'elenco dei file (Requisito 4):
 * d'insieme, dei requisiti, delle decisioni e dei piani.
 */
export const COLLECTION_VIEWS: readonly ViewId[] = ['all', 'requirements', 'decisions', 'plans'];

/** Il tipo di elemento riunito da una vista di raccolta. */
const COLLECTED: Record<string, Element['kind']> = {
  requirements: 'requirement',
  decisions: 'adr',
  plans: 'plan',
};

/** Le viste grafiche del progetto (model.md, sezione 5), nell'ordine dell'elenco dei file (Requisito 4). */
export function viewIds(project: ResolvedProject): ViewId[] {
  const els = [...project.elements.values()];
  const ids: ViewId[] = COLLECTION_VIEWS.filter((v) => {
    const kind = COLLECTED[v];
    return !kind || els.some((e) => e.kind === kind);
  });
  for (const f of project.content.files) {
    const view = requirementFileView(project, f.path);
    if (view) ids.push(view);
  }
  for (const e of els) if (e.kind === 'adr' || e.kind === 'plan') ids.push(e.id);
  return ids;
}

/** La vista del documento che contiene un elemento: quella che si apre dal suo nodo esterno (Requisito 4). */
export function viewOf(project: ResolvedProject, e: Element): ViewId {
  switch (e.kind) {
    case 'requirement':
      return requirementFileView(project, e.path) ?? 'requirements';
    case 'decision':
      return e.adr;
    default:
      return e.id;
  }
}

/**
 * La vista del file di requisito `path`: `Req-N`, solo se Req-N è letto da quel file. Se Req-N è un duplicato
 * scartato (vince la sua prima forma), il file non ha una vista propria e i suoi requisiti stanno nella vista dei
 * requisiti.
 */
function requirementFileView(project: ResolvedProject, path: string): ViewId | undefined {
  const f = fileOf(project, path);
  if (f?.kind !== 'requirement-file') return undefined;
  const id = reqId(f.number!);
  return project.elements.get(id)?.path === path ? id : undefined;
}

const filesByPath = new WeakMap<DiscoveredFile[], Map<string, DiscoveredFile>>();

function fileOf(project: ResolvedProject, path: string): DiscoveredFile | undefined {
  const files = project.content.files;
  let byPath = filesByPath.get(files);
  if (!byPath) filesByPath.set(files, (byPath = new Map(files.map((f) => [f.path, f]))));
  return byPath.get(path);
}

/**
 * Proietta il progetto risolto su una vista (model.md, sezione 5): nodi interni ed esterni, collegamenti uniti per
 * tipo e contenimenti. `undefined` se la vista non esiste.
 */
export function projectView(
  project: ResolvedProject,
  id: ViewId,
  options: ViewOptions = {},
): View | undefined {
  const internal = internalElements(project, id, options);
  if (!internal) return undefined;
  const overview = id === 'all';
  const { elements } = project;

  // Il nodo che rappresenta un elemento nella vista, e la decisione che il nodo del suo ADR rappresenta.
  const nodeFor = (eid: string): { node: string; decision?: string } | undefined => {
    const e = elements.get(eid)!;
    if (internal.has(eid) && !(overview && e.kind === 'decision')) return { node: eid };
    if (e.kind === 'decision') {
      if (overview && !internal.has(e.adr)) return undefined;
      return { node: e.adr, decision: eid };
    }
    return overview ? undefined : { node: eid };
  };

  const nodes = new Map<string, ViewNode>();
  const addNode = (eid: string, external: boolean) => {
    if (!nodes.has(eid)) nodes.set(eid, node(project, elements.get(eid)!, external));
  };
  for (const eid of internal) {
    if (!(overview && elements.get(eid)!.kind === 'decision')) addNode(eid, false);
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
    const b = root ? nodeFor(root) : nodeFor(r.to);
    if (!a || !b || a.node === b.node) continue;
    addNode(a.node, !internal.has(a.node));
    addNode(b.node, !internal.has(b.node));
    addLink(a.node, b.node, r, [a.decision, b.decision], root && root !== r.to ? r.to : undefined);
  }

  // Contenimenti: la gerarchia dei requisiti e, nella vista di un ADR, l'ADR con le sue decisioni.
  const containments: ViewLink[] = [];
  for (const n of nodes.values()) {
    if (n.external) continue;
    const e = elements.get(n.id)!;
    const parent = e.kind === 'requirement' ? e.parent : e.kind === 'decision' ? e.adr : undefined;
    if (parent && nodes.has(parent) && !nodes.get(parent)!.external) {
      const key = `${parent}>${CONTAINMENT}>${n.id}`;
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
  for (const n of finalNodes) {
    if (!passesElementFilters(elements.get(n.id)!, options, elements)) n.filteredOut = true;
  }

  return { id, nodes: sortNodes(finalNodes, elements), links: [...containments, ...result] };
}

/** Gli elementi che hanno un nodo interno nella vista; `undefined` se la vista non esiste. */
function internalElements(
  project: ResolvedProject,
  id: ViewId,
  options: ViewOptions,
): Set<string> | undefined {
  const els = [...project.elements.values()];
  const ids = (pred: (e: Element) => boolean) => new Set(els.filter(pred).map((e) => e.id));
  const kind = COLLECTED[id];
  if (kind) {
    if (!els.some((e) => e.kind === kind)) return undefined;
    // La vista delle decisioni contiene ogni ADR con le sue decisioni, come la vista di un ADR (Requisito 4.1).
    return ids((e) => e.kind === kind || (kind === 'adr' && e.kind === 'decision'));
  }
  if (id === 'all') {
    const { requirements = true, adrs = true, plans = true } = options;
    return ids(
      (e) =>
        (e.kind === 'requirement' && requirements) ||
        ((e.kind === 'adr' || e.kind === 'decision') && adrs) ||
        (e.kind === 'plan' && plans),
    );
  }
  const e = project.elements.get(id);
  if (!e) return undefined;
  if (e.kind === 'adr') return ids((x) => x.id === id || (x.kind === 'decision' && x.adr === id));
  if (e.kind === 'plan') return new Set([id]);
  if (e.kind === 'requirement') {
    // La vista di un file di requisito: esiste solo se Req-N viene da un file di `requirements/`.
    if (requirementFileView(project, e.path) !== id) return undefined;
    return ids((x) => x.kind === 'requirement' && x.path === e.path);
  }
  return undefined;
}

/** `Req-N` se tutti i riferimenti della relazione vengono da `Req-N.*`, cioè se la relazione nasce solo da lì. */
function subtreeRoot(r: Relation): string | undefined {
  const root = r.sources[0]?.subtree;
  return root && r.sources.every((s) => s.subtree) ? root : undefined;
}

function node(project: ResolvedProject, e: Element, external: boolean): ViewNode {
  const n: ViewNode = {
    id: e.id,
    kind: e.kind,
    role: e.role,
    formatType: e.formatType,
    header: e.header,
    title: e.title,
    external,
    view: viewOf(project, e),
  };
  if (e.kind === 'decision' && e.summary) n.summary = e.summary;
  if (e.kind !== 'decision' && e.status) n.status = e.status;
  if (e.kind === 'requirement' && e.priority) n.priority = e.priority;
  if (e.kind === 'adr') {
    n.decisions = e.decisions.length;
    if (project.superseded.has(e.id)) n.superseded = true;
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
 * Filtri sugli elementi (Requisito 11): il tipo è il ruolo (ADR-012 D2); per il tipo e per lo stato una decisione
 * vale come il suo registro; la priorità riguarda solo i requisiti. `nessuna` e `nessuno` scelgono gli elementi
 * senza un valore riconosciuto.
 */
function passesElementFilters(e: Element, o: ViewOptions, elements: Map<string, Element>): boolean {
  const owner = e.kind === 'decision' ? elements.get(e.adr) : e;
  if (!owner || owner.kind === 'decision') return true;
  if (o.kinds && !o.kinds.includes(owner.role)) return false;
  if (o.priorities && owner.kind === 'requirement') {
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
