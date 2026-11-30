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
import type { FormatAdapter } from '../formats/adapter';
import { splitFileLink } from '../kit/links';
import { adapterAt, adaptersOf } from './adapters';
import { allWarnings } from './read';

/**
 * Risolve il progetto letto (model.md, sezione 4; ADR-006 D3): collega ogni riferimento all'elemento che indica e
 * ne ricava le relazioni, con il loro tipo. Riparte ogni volta dall'insieme dei documenti letti.
 */
export function resolveProject(content: ProjectContent): ResolvedProject {
  const elements = content.elements;
  const children = childrenOf(elements);
  const relations = new Map<string, Relation>();
  const unresolved: UnresolvedReference[] = [];
  const warnings: Warning[] = [];

  const add = (from: Element, to: string, kind: RelationKind, source: RelationSource) => {
    if (to === from.id) return; // un elemento che cita se stesso non crea un riferimento (format-archcentric.md, sezione 6.2)
    const key = `${from.id}>${kind.type}>${to}`;
    let r = relations.get(key);
    if (!r) relations.set(key, (r = { from: from.id, to, ...kind, sources: [] }));
    r.sources.push(source);
  };

  const resolve = (
    from: Element,
    written: RawReference,
    kind: RelationKind,
    adapter: FormatAdapter | undefined,
    attribute?: string,
  ) => {
    const ref = written.byPath ? located(written, adapter) : written;
    if (!ref) return;
    const path = ref.path ?? from.path;
    const source: RelationSource = {
      path,
      line: ref.line,
      form: ref.form,
      ...(attribute !== undefined ? { attribute } : {}),
    };
    if (!elements.has(ref.target)) {
      // La destinazione come si mostra: il nome scritto, se l'identificatore è sintetico (ADR-015 D4).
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
        kind: 'riferimento-non-risolto',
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
    // Un sottoalbero (`Req-N.*`): una relazione verso l'elemento e una verso ciascuno di quelli che contiene.
    for (const id of [ref.target, ...descendants(ref.target, children)]) {
      add(from, id, kind, { ...source, subtree: ref.target });
    }
  };

  /**
   * Un link a un file di un altro formato (ADR-012 D5): il formato che rivendica il file dice quale elemento indica.
   * Un link a un file di nessun altro formato, o che non indica un elemento, non è un riferimento.
   */
  const located = (
    ref: RawReference,
    adapter: FormatAdapter | undefined,
  ): RawReference | undefined => {
    const { path, anchor } = splitFileLink(ref.target);
    const owner = adapterAt(content, path);
    const target = owner && owner !== adapter ? owner.locate(path, anchor, content) : undefined;
    if (target === undefined) return undefined;
    const resolved: RawReference = { ...ref, target };
    delete resolved.byPath;
    return resolved;
  };

  for (const e of elements.values()) {
    const adapter = adapterAt(content, e.path);
    for (const a of e.attributes) {
      const { kind, subtrees } = adapter?.relation(a.name, e) ?? {
        kind: CITATION_KIND,
        subtrees: false,
      };
      for (const ref of a.references) {
        resolve(e, subtrees ? ref : { ...ref, subtree: false }, kind, adapter, a.name);
      }
    }
    for (const ref of e.references) resolve(e, ref, ref.relation ?? CITATION_KIND, adapter);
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
    superseded: new Set(
      adaptersOf(content).flatMap((a) => [...a.resolve(content, list).superseded]),
    ),
    warnings: [...allWarnings(content), ...warnings],
  };
}

/** Gli elementi contenuti direttamente in ciascun elemento, in ordine di lettura. */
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

/** Tutti gli elementi contenuti in un elemento, a qualunque profondità, in ordine di lettura. */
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
