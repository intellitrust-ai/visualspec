import { allWarnings } from '../read/project';
import type { Element, ProjectRead, RawReference, Warning } from '../read/types';
import { isDateAttr, isPriorityAttr, isStatusAttr } from '../read/text';
import { CITATION, relationType } from './relation-types';
import type { Relation, RelationSource, ResolvedProject, UnresolvedReference } from './types';

/**
 * Risolve il progetto letto (model.md, sezione 4; ADR-006 D3): collega ogni riferimento all'elemento che indica e
 * ne ricava le relazioni, con il loro tipo. Riparte ogni volta dall'insieme dei documenti letti.
 */
export function resolveProject(read: ProjectRead): ResolvedProject {
  const elements = read.elements;
  const children = childrenOf(elements);
  const relations = new Map<string, Relation>();
  const unresolved: UnresolvedReference[] = [];
  const warnings: Warning[] = [];

  const add = (from: Element, to: string, type: string, label: string, source: RelationSource) => {
    if (to === from.id) return; // un elemento che cita se stesso non crea un riferimento (format.md, sezione 6.2)
    const key = `${from.id}>${type}>${to}`;
    let r = relations.get(key);
    if (!r) relations.set(key, (r = { from: from.id, to, type, label, sources: [] }));
    r.sources.push(source);
  };

  const resolve = (
    from: Element,
    ref: RawReference,
    { type, label }: { type: string; label: string },
    attribute?: string,
  ) => {
    const source: RelationSource = {
      path: from.path,
      line: ref.line,
      form: ref.form,
      ...(attribute !== undefined ? { attribute } : {}),
    };
    if (!elements.has(ref.target)) {
      const target = ref.subtree ? `${ref.target}.*` : ref.target;
      unresolved.push({
        from: from.id,
        target,
        path: from.path,
        line: ref.line,
        ...(attribute !== undefined ? { attribute } : {}),
      });
      warnings.push({
        kind: 'riferimento-non-risolto',
        message: `${target} non esiste: il riferimento non è risolto`,
        path: from.path,
        line: ref.line,
        element: from.id,
      });
      return;
    }
    if (!ref.subtree) {
      add(from, ref.target, type, label, source);
      return;
    }
    // `Req-N.*`: una relazione verso Req-N e una verso ciascuno dei suoi discendenti (format.md, sezione 6.3).
    for (const id of [ref.target, ...descendants(ref.target, children)]) {
      add(from, id, type, label, { ...source, subtree: ref.target });
    }
  };

  const citation = { type: CITATION, label: CITATION };
  for (const e of elements.values()) {
    for (const a of e.attributes) {
      const kind = recognizedAttribute(e, a.name);
      for (const ref of a.references) {
        if (kind) resolve(e, { ...ref, subtree: false }, kind, a.name);
        else resolve(e, ref, relationType(a.name), a.name);
      }
    }
    for (const ref of e.references) resolve(e, ref, citation);
  }

  const list = [...relations.values()];
  const outgoing = groupBy(list, (r) => r.from);
  const incoming = groupBy(list, (r) => r.to);
  return {
    read,
    elements,
    relations: list,
    outgoing,
    incoming,
    unresolved,
    children,
    superseded: superseded(elements, list),
    warnings: [...allWarnings(read), ...warnings],
  };
}

/**
 * Stato, priorità e data non sono attributi di relazione (format.md, sezione 6.3): i riferimenti dello stato di un
 * elemento superato sono relazioni `Sostituito da`, tutti gli altri sono citazioni. `undefined` per gli altri
 * attributi, che sono attributi di relazione.
 */
function recognizedAttribute(
  e: Element,
  name: string,
): { type: string; label: string } | undefined {
  if (isStatusAttr(name)) {
    const superseded = e.kind !== 'decision' && e.status === 'superato';
    return superseded ? relationType('Sostituito da') : { type: CITATION, label: CITATION };
  }
  if (isPriorityAttr(name) || isDateAttr(name)) return { type: CITATION, label: CITATION };
  return undefined;
}

function childrenOf(elements: Map<string, Element>): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const e of elements.values()) {
    if (e.kind !== 'requirement' || !e.parent) continue;
    const list = children.get(e.parent) ?? [];
    list.push(e.id);
    children.set(e.parent, list);
  }
  return children;
}

/** Tutti i discendenti di un requisito, a qualunque profondità, in ordine di lettura. */
export function descendants(id: string, children: Map<string, string[]>): string[] {
  const out: string[] = [];
  for (const c of children.get(id) ?? []) out.push(c, ...descendants(c, children));
  return out;
}

/**
 * Un ADR è superato se il suo stato è `superato`, se è la destinazione di `Sostituisce` o se è l'origine di
 * `Sostituito da` (model.md, sezione 3; format.md, sezione 6.3).
 */
function superseded(elements: Map<string, Element>, relations: Relation[]): Set<string> {
  const out = new Set<string>();
  for (const e of elements.values()) if (e.kind === 'adr' && e.status === 'superato') out.add(e.id);
  for (const r of relations) {
    if (r.type === 'sostituisce' && elements.get(r.to)?.kind === 'adr') out.add(r.to);
    if (r.type === 'sostituito-da' && elements.get(r.from)?.kind === 'adr') out.add(r.from);
  }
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
