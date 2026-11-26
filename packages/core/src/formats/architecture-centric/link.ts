import type { FormatCategory } from '@visualspec/protocol';
import type { DocumentContent, Element, Warning } from '../../model/types';
import type { FormatContent } from '../adapter';
import { readingOrder } from './discover';
import { isPrefix } from './ids';
import { ac, type RequirementElement } from './types';

/**
 * I legami tra i documenti del formato: toglie i duplicati (vale il primo nell'ordine dei Requisiti 21.3, 21.4 e
 * 21.7), ricava la gerarchia dei requisiti (format-archcentric.md, sezione 3.4) e segnala l'assenza di requisiti o di ADR, per le
 * categorie in cui il formato è attivo.
 */
export function link(
  documents: readonly DocumentContent[],
  categories: ReadonlySet<FormatCategory>,
): FormatContent {
  const warnings: Warning[] = [];
  const elements = new Map<string, Element>();
  const rank = new Map(documents.map((d) => [d.path, readingOrder(d)]));
  const ordered = [...documents].sort(
    (a, b) =>
      rank.get(a.path)! - rank.get(b.path)! || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  );
  for (const d of ordered) {
    for (const e of d.elements.map(ac)) {
      const first = elements.get(e.id);
      if (!first) {
        elements.set(e.id, e);
        continue;
      }
      if (e.kind === 'decision') continue; // segnalato con il suo ADR
      const kind: 'requisito-duplicato' | 'adr-duplicato' | 'piano-duplicato' =
        e.kind === 'requirement'
          ? 'requisito-duplicato'
          : e.kind === 'adr'
            ? 'adr-duplicato'
            : 'piano-duplicato';
      warnings.push({
        kind,
        params: { id: e.id, first: { path: first.path, line: first.line } },
        path: e.path,
        line: e.line,
        element: e.id,
      });
    }
  }
  // Le decisioni di un ADR duplicato appartengono all'ADR scartato, anche nello stesso file: si tolgono anche loro.
  for (const [id, e] of elements) {
    if (ac(e).kind !== 'decision') continue;
    const adr = elements.get(e.parent!);
    const inAdr = adr?.path === e.path && e.lineStart >= adr.lineStart && e.lineEnd <= adr.lineEnd;
    if (!inAdr) elements.delete(id);
  }

  assignParents(elements);

  const all = [...elements.values()].map(ac);
  if (categories.has('specifications') && !all.some((e) => e.kind === 'requirement')) {
    warnings.push({ kind: 'requisiti-mancanti', params: {}, path: '' });
  }
  if (categories.has('architecture-decisions') && !all.some((e) => e.kind === 'adr')) {
    warnings.push({ kind: 'adr-mancanti', params: {}, path: '' });
  }
  return { elements, warnings };
}

/** Il padre di un requisito è il requisito esistente con il prefisso di numero più lungo. */
function assignParents(elements: Map<string, Element>) {
  const reqs = [...elements.values()]
    .map(ac)
    .filter((e): e is RequirementElement => e.kind === 'requirement');
  for (const r of reqs) {
    let parent: RequirementElement | undefined;
    for (const c of reqs) {
      if (isPrefix(c.number, r.number) && (!parent || c.number.length > parent.number.length))
        parent = c;
    }
    if (parent) r.parent = parent.id;
    else delete r.parent;
  }
}
