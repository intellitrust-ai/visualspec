import {
  CITATION_KIND,
  type Element,
  type ProjectContent,
  type RawReference,
  type Relation,
  type RelationKind,
  type RelationSource,
  type ResolvedProject,
  type UnresolvedReference,
  type Warning,
} from '../model/types';
import { adapterAt, adapterOf } from './adapters';
import { allWarnings } from './read';

/**
 * Resolves the read project (model.md, section 4; ADR-006 D3): links each reference to the element it points to and
 * derives the relations from them, with their type. It starts again every time from the set of read documents.
 */
export function resolveProject(content: ProjectContent): ResolvedProject {
  const elements = content.elements;
  const children = childrenOf(elements);
  const relations = new Map<string, Relation>();
  const unresolved: UnresolvedReference[] = [];
  const warnings: Warning[] = [];

  const add = (from: Element, to: string, kind: RelationKind, source: RelationSource) => {
    if (to === from.id) return; // an element citing itself does not create a reference (format-archcentric.md, section 6.2)
    const key = `${from.id}>${kind.type}>${to}`;
    let r = relations.get(key);
    if (!r) relations.set(key, (r = { from: from.id, to, ...kind, sources: [] }));
    r.sources.push(source);
  };

  const resolve = (from: Element, ref: RawReference, kind: RelationKind, attribute?: string) => {
    const path = ref.path ?? from.path;
    const source: RelationSource = {
      path,
      line: ref.line,
      form: ref.form,
      ...(attribute !== undefined ? { attribute } : {}),
    };
    if (!elements.has(ref.target)) {
      // The target as shown: the written name, if the identifier is synthetic (ADR-015 D4).
      const shown = ref.label ?? ref.target;
      const target = ref.subtree ? `${shown}.*` : shown;
      unresolved.push({
        from: from.id,
        target,
        path,
        line: ref.line,
        ...(attribute !== undefined ? { attribute } : {}),
      });
      warnings.push({
        kind: 'unresolved-reference',
        params: { target },
        path,
        line: ref.line,
        element: from.id,
      });
      return;
    }
    if (!ref.subtree) {
      add(from, ref.target, kind, source);
      return;
    }
    // A subtree (`Req-N.*`): one relation to the element and one to each of those it contains.
    for (const id of [ref.target, ...descendants(ref.target, children)]) {
      add(from, id, kind, { ...source, subtree: ref.target });
    }
  };

  for (const e of elements.values()) {
    const adapter = adapterAt(content, e.path);
    for (const a of e.attributes) {
      const { kind, subtrees } = adapter?.relation(a.name, e) ?? {
        kind: CITATION_KIND,
        subtrees: false,
      };
      for (const ref of a.references) {
        resolve(e, subtrees ? ref : { ...ref, subtree: false }, kind, a.name);
      }
    }
    for (const ref of e.references) resolve(e, ref, ref.relation ?? CITATION_KIND);
  }

  const list = [...relations.values()];
  const outgoing = groupBy(list, (r) => r.from);
  const incoming = groupBy(list, (r) => r.to);
  return {
    content,
    elements,
    relations: list,
    outgoing,
    incoming,
    unresolved,
    children,
    statuses: adapterOf(content)?.resolve(content, list).statuses ?? new Map(),
    warnings: [...allWarnings(content), ...warnings],
  };
}

/** The elements directly contained in each element, in reading order. */
function childrenOf(elements: Map<string, Element>): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const e of elements.values()) {
    if (!e.parent) continue;
    const list = children.get(e.parent) ?? [];
    list.push(e.id);
    children.set(e.parent, list);
  }
  return children;
}

/** All the elements contained in an element, at any depth, in reading order. */
export function descendants(id: string, children: Map<string, string[]>): string[] {
  const out: string[] = [];
  for (const c of children.get(id) ?? []) out.push(c, ...descendants(c, children));
  return out;
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const t of items) {
    const k = key(t);
    const list = map.get(k);
    if (list) list.push(t);
    else map.set(k, [t]);
  }
  return map;
}
