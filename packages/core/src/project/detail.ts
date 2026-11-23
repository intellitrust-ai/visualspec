import type { DetailRelation, ElementDetail } from '@visualspec/protocol';
import { renderElement } from '../render/document';
import type { Relation, ResolvedProject } from '../resolve/types';
import { viewOf } from './views';

/**
 * Il dettaglio di un elemento per il pannello di dettaglio (Requisito 10; ADR-006 D2): attributi, testo in HTML,
 * relazioni in ingresso e in uscita con le citazioni (Requisito 11), riferimenti non risolti e avvisi. `text` è il
 * testo del documento che contiene l'elemento. `undefined` se l'elemento non esiste.
 */
export function elementDetail(
  project: ResolvedProject,
  id: string,
  text: string,
): ElementDetail | undefined {
  const e = project.elements.get(id);
  if (!e) return undefined;
  const { html, diagrams, attributes } = renderElement(project, e, text);

  const relation = (r: Relation, other: string): DetailRelation => {
    const o = project.elements.get(other)!;
    const subtree = r.sources[0]?.subtree;
    return {
      type: r.type,
      label: r.label,
      role: r.role,
      element: {
        id: o.id,
        kind: o.kind,
        role: o.role,
        header: o.header,
        title: o.title,
        view: viewOf(project, o),
      },
      sources: r.sources.map((s) => ({
        path: s.path,
        line: s.line,
        ...(s.attribute !== undefined ? { attribute: s.attribute } : {}),
      })),
      ...(subtree && r.sources.every((s) => s.subtree === subtree) ? { subtree } : {}),
    };
  };

  const detail: ElementDetail = {
    id: e.id,
    kind: e.kind,
    role: e.role,
    formatType: e.formatType,
    header: e.header,
    title: e.title,
    path: e.path,
    line: e.line,
    view: viewOf(project, e),
    attributes,
    html,
    diagrams,
    outgoing: (project.outgoing.get(id) ?? []).map((r) => relation(r, r.to)),
    incoming: (project.incoming.get(id) ?? []).map((r) => relation(r, r.from)),
    unresolved: project.unresolved
      .filter((u) => u.from === id)
      .map((u) => ({
        target: u.target,
        path: u.path,
        line: u.line,
        ...(u.attribute !== undefined ? { attribute: u.attribute } : {}),
      })),
    warnings: project.warnings.filter((w) => w.element === id),
  };
  switch (e.kind) {
    case 'requirement': {
      if (e.status) detail.status = e.status;
      if (e.priority) detail.priority = e.priority;
      if (e.parent) detail.parent = e.parent;
      const children = project.children.get(id);
      if (children?.length) detail.children = children;
      break;
    }
    case 'adr':
      if (e.status) detail.status = e.status;
      if (e.date) detail.date = e.date;
      if (project.superseded.has(id)) detail.superseded = true;
      detail.decisions = e.decisions.filter((d) => project.elements.has(d));
      detail.sections = e.sections.map((s) => ({ type: s.type, title: s.title, line: s.line }));
      break;
    case 'decision':
      detail.adr = e.adr;
      if (e.summary) detail.summary = e.summary;
      break;
    case 'plan':
      if (e.status) detail.status = e.status;
      if (e.date) detail.date = e.date;
      break;
  }
  return detail;
}
