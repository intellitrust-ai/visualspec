import type { DetailRelation, ElementDetail } from '@visualspec/protocol';
import { renderElement } from '../render/document';
import type { Relation, ResolvedProject } from '../model/types';
import { adapterAt } from './adapters';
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
  const adapter = adapterAt(project, e.path);

  const relation = (r: Relation, other: string): DetailRelation => {
    const o = project.elements.get(other)!;
    const subtree = r.sources[0]?.subtree;
    return {
      type: r.type,
      label: r.label,
      role: r.role,
      element: {
        id: o.id,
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
    role: e.role,
    formatType: e.formatType,
    format: adapter
      ? { id: adapter.id, name: adapter.name, categories: [...adapter.categories] }
      : { id: '', name: '', categories: [] },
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
  if (e.status) detail.status = e.status;
  if (e.priority) detail.priority = e.priority;
  if (e.date) detail.date = e.date;
  if (e.progress) detail.progress = e.progress;
  if (e.summary) detail.summary = e.summary;
  if (project.superseded.has(id)) detail.superseded = true;
  // Il contenitore e gli elementi contenuti: per una decisione il suo registro, per un registro le sue decisioni.
  const children = project.children.get(id) ?? [];
  if (e.role === 'decisione') {
    if (e.parent) detail.adr = e.parent;
  } else if (e.parent) detail.parent = e.parent;
  if (e.role === 'registro') detail.decisions = children;
  else if (children.length) detail.children = children;
  if (e.sections) {
    detail.sections = e.sections.map((s) => ({ type: s.type, title: s.title, line: s.line }));
  }
  return detail;
}
