import type { DetailRelation, ElementDetail, ProposedText } from '@visualspec/protocol';
import { renderElement } from '../render/document';
import type { Relation, ResolvedProject } from '../model/types';
import { adapterAt } from './adapters';
import { shownName, viewOf } from './views';

/**
 * Il dettaglio di un elemento per il pannello di dettaglio (Requisito 10; ADR-006 D2): attributi, testo in HTML,
 * relazioni in ingresso e in uscita con le citazioni (Requisito 11), riferimenti non risolti, testi proposti dai
 * cambiamenti (Requisito 22.2) e avvisi. `text` è il testo del documento che contiene l'elemento, `textOf` quello di
 * un altro file del progetto (il file in cui è scritto un testo proposto). `undefined` se l'elemento non esiste.
 */
export function elementDetail(
  project: ResolvedProject,
  id: string,
  text: string,
  textOf: (path: string) => string | undefined = () => undefined,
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
      ...(r.names ? { names: r.names } : {}),
      role: r.role,
      element: {
        id: o.id,
        role: o.role,
        header: shownName(project, o),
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
  // Il contenitore e gli elementi contenuti: per una decisione il suo registro o il suo cambiamento, per un registro o
  // un cambiamento le sue decisioni.
  const children = project.children.get(id) ?? [];
  if (e.role === 'decisione') {
    if (e.parent) detail.adr = e.parent;
  } else if (e.parent) detail.parent = e.parent;
  const isDecision = (c: string) => project.elements.get(c)?.role === 'decisione';
  const decisions = children.filter(isDecision);
  const others = children.filter((c) => !isDecision(c));
  if (e.role === 'registro' || (e.role === 'cambiamento' && decisions.length)) {
    detail.decisions = decisions;
  }
  if (others.length) detail.children = others;
  const named = [e.parent, ...children].filter((x): x is string => !!x && project.elements.has(x));
  if (named.length) {
    detail.related = Object.fromEntries(
      named.map((x) => {
        const o = project.elements.get(x)!;
        return [x, { header: o.header, role: o.role, formatType: o.formatType }];
      }),
    );
  }
  const proposed = (e.proposals ?? []).flatMap((p): ProposedText[] => {
    const change = project.elements.get(p.from);
    const written = p.path === e.path ? text : textOf(p.path);
    if (!change || written === undefined) return [];
    const at = { ...e, path: p.path, line: p.line, lineStart: p.lineStart, lineEnd: p.lineEnd };
    const { html: proposal, diagrams: blocks } = renderElement(project, at, written);
    return [
      {
        change: {
          id: change.id,
          header: change.header,
          title: change.title,
          view: viewOf(project, change),
        },
        path: p.path,
        line: p.line,
        html: proposal,
        diagrams: blocks,
      },
    ];
  });
  if (proposed.length) detail.proposed = proposed;
  if (e.sections) {
    detail.sections = e.sections.map((s) => ({ type: s.type, title: s.title, line: s.line }));
  }
  return detail;
}
