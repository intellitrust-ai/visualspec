import type { View, ViewId, ViewLink, ViewNode, ViewOptions } from '@visualspec/protocol';
import {
  CONTAINMENT_KIND,
  definedIn,
  statusOf,
  type Element,
  type Relation,
  type ResolvedProject,
} from '../model/types';
import { containersOf, OVERVIEW, type Containers } from './containers';
import { structureOf } from './structure';

export { OVERVIEW };

const CITATION = 'citation';

/** The project's graph views (model.md, section 5), in the order of the file list (Requirement 4). */
export const viewIds = (project: ResolvedProject): ViewId[] => [...containersOf(project).ids];

/**
 * How an element is named outside its node (in another element's detail, among search results): the header, preceded
 * by the container's for a decision, which alone does not say which record or change it belongs to (`ADR-004/D2`,
 * `add-2fa/D1`).
 */
export function shownName(project: ResolvedProject, e: Element): string {
  const parent = structureOf(project).isPart(e) ? project.elements.get(e.parent) : undefined;
  return parent ? `${parent.header}/${e.header}` : e.header;
}

/** The view that opens from an element's external node (Requirement 4): that of its outermost element. */
export const viewOf = (project: ResolvedProject, e: Element): ViewId =>
  containersOf(project).viewOf(e);

/**
 * Projects the resolved project onto a view (model.md, section 5): internal and external nodes, links merged by type
 * and containment. `undefined` if the view does not exist.
 */
export function projectView(
  project: ResolvedProject,
  id: ViewId,
  options: ViewOptions = {},
): View | undefined {
  const containers = containersOf(project);
  const internal = containers.internal(id, options);
  if (!internal) return undefined;
  const overview = id === OVERVIEW;
  const { elements } = project;
  const structure = structureOf(project);
  const isPart = (e: Element) => structure.isPart(e);
  // The types the internal elements ask to show on their container (ADR-012 D5).
  const gathered = new Set<string>();
  if (!overview) {
    for (const eid of internal)
      for (const t of structure.gathers(elements.get(eid)!.type)) gathered.add(t);
  }

  // The node that represents an element in the view, and the part the node of its container represents: a part
  // without a node of its own (external, or in the overview) is represented by its container, and so is an external
  // element of a type that an internal element gathers (`gathers`). An internal node does not represent other
  // elements: the link would go to their container, which is in the view.
  const nodeFor = (
    eid: string,
  ): { node: string; part?: string; gathered?: boolean } | undefined => {
    const e = elements.get(eid)!;
    if (internal.has(eid) && !(overview && isPart(e))) return { node: eid };
    if (isPart(e)) {
      if (overview && !internal.has(e.parent)) return undefined;
      return { node: e.parent, part: eid };
    }
    if (overview) return undefined;
    const parent = e.parent !== undefined ? elements.get(e.parent) : undefined;
    if (gathered.has(e.type) && parent && !internal.has(parent.id)) {
      return { node: parent.id, gathered: true };
    }
    return { node: eid };
  };

  const nodes = new Map<string, ViewNode>();
  // The elements each external node stands for: its own, its parts, those it represents.
  const standsFor = new Map<string, Set<string>>();
  const addNode = (eid: string, external: boolean, element: string) => {
    if (!nodes.has(eid)) {
      nodes.set(eid, node(project, containers, elements.get(eid)!, external, structure));
      standsFor.set(eid, new Set());
    }
    standsFor.get(eid)!.add(element);
  };
  for (const eid of internal) {
    if (!(overview && isPart(elements.get(eid)!))) addNode(eid, false, eid);
  }

  const links = new Map<
    string,
    ViewLink & { relations: Set<Relation>; collapsed: Set<string>; partIds: Set<string> }
  >();
  // The links that reach a node gathering external elements (`gathers`).
  const gathering = new Set<string>();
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

  // The context containers (the change in the view of `design.md`) are internal, but their relations do not count.
  const context = containers.contextOf(id);
  for (const r of project.relations) {
    const fromInternal = internal.has(r.from) && !context.has(r.from);
    const toInternal = internal.has(r.to) && !context.has(r.to);
    if (!fromInternal && !toInternal) continue;
    const a = nodeFor(r.from);
    // A `Req-N.*` reference to external requirements is gathered on `Req-N`'s node (Requirement 4).
    const root = !toInternal && !overview ? subtreeRoot(r) : undefined;
    const to = root ?? r.to;
    const b = nodeFor(to);
    if (!a || !b || a.node === b.node) continue;
    addNode(a.node, !internal.has(a.node), r.from);
    addNode(b.node, !internal.has(b.node), to);
    addLink(a.node, b.node, r, [a.part, b.part], root && root !== r.to ? r.to : undefined);
    for (const end of [a, b]) if (end.gathered) gathering.add(`${a.node}>${r.type}>${b.node}`);
  }

  // Containment: an element and its container, if both have an internal node (the requirement hierarchy, an ADR and
  // its parts).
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
  // Filters first: a citation is hidden only by a typed link that stays in the view.
  result = filterLinks(result, nodes, options);
  result = hideCitationsUnderTypedLinks(result);

  // A node gathering relations all written in one document opens that document's view (Requirement 4.4): the links
  // left after the filters count, not the hidden citations.
  const writtenIn = new Map<string, Set<string>>();
  for (const l of result) {
    if (!gathering.has(l.key)) continue;
    for (const end of [l.from, l.to]) {
      if (!nodes.get(end)!.external) continue;
      const paths = writtenIn.get(end) ?? new Set();
      // The relations written outside their source's document count, like those of a delta: a citation in a change's
      // design belongs to its document, and the cited capability opens its own view.
      for (const r of links.get(l.key)!.relations) {
        const from = definedIn(elements.get(r.from)!);
        for (const s of r.sources) paths.add(s.path === from ? '' : s.path);
      }
      writtenIn.set(end, paths);
    }
  }
  for (const [eid, paths] of writtenIn) {
    const only = paths.size === 1 ? [...paths][0]! : '';
    const view = only ? containers.documentView(only) : undefined;
    if (view !== undefined && view !== id) nodes.get(eid)!.view = view;
  }

  // External nodes left without links leave the view (model.md, section 5).
  const linked = new Set(result.flatMap((l) => [l.from, l.to]));
  const finalNodes = [...nodes.values()].filter((n) => !n.external || linked.has(n.id));
  // An external node is excluded by the element filters only if all the elements it stands for are: the capability
  // representing the requirements a change touches stays if at least one of them passes the filter.
  for (const n of finalNodes) {
    const held = n.external ? standsFor.get(n.id)! : [n.id];
    if (![...held].some((h) => passesElementFilters(project, elements.get(h)!, options))) {
      n.filteredOut = true;
    }
  }

  return { id, nodes: sortNodes(finalNodes, elements), links: [...containments, ...result] };
}

/** `Req-N` if all the relation's references come from `Req-N.*`, that is if the relation comes only from there. */
function subtreeRoot(r: Relation): string | undefined {
  const root = r.sources[0]?.subtree;
  return root && r.sources.every((s) => s.subtree) ? root : undefined;
}

function node(
  project: ResolvedProject,
  containers: Containers,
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
    view: containers.viewOf(e),
  };
  if (structure.isPart(e)) n.part = true;
  if (e.summary) n.summary = e.summary;
  const status = statusOf(project, e);
  if (status) n.status = status;
  if (e.values && Object.keys(e.values).length) n.values = { ...e.values };
  if (e.progress) n.progress = e.progress;
  // A container of parts shows their number, zero included (ADR-012 D3).
  if (structure.hasParts(e.type)) {
    n.parts = (project.children.get(e.id) ?? []).filter((c) =>
      structure.isPart(project.elements.get(c)!),
    ).length;
  }
  return n;
}

/**
 * Between two nodes, a typed link hides the citation, in either direction (Requirement 9.2). The comparison is
 * between the nodes, not between the elements they represent (model.md, section 5).
 */
function hideCitationsUnderTypedLinks(links: ViewLink[]): ViewLink[] {
  const pair = (l: ViewLink) => [l.from, l.to].sort().join('\n');
  const typed = new Set(links.filter((l) => l.type !== CITATION).map(pair));
  return links.filter((l) => l.type !== CITATION || !typed.has(pair(l)));
}

/** Link filters (Requirement 11; model.md, section 5). */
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
 * Element filters (Requirement 11), with the format's identifiers: for type and status a part counts as its
 * container; an attribute filters only the types that have it. `none` picks the elements without a recognised value.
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

/** Internal nodes first, then external ones, each in the elements' reading order. */
function sortNodes(nodes: ViewNode[], elements: Map<string, Element>): ViewNode[] {
  const order = new Map([...elements.keys()].map((k, i) => [k, i]));
  return nodes.sort(
    (a, b) => Number(a.external) - Number(b.external) || order.get(a.id)! - order.get(b.id)!,
  );
}
