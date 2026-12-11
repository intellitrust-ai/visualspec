import type { DocumentContent, Element, Warning } from '../../model/types';
import type { FormatContent } from '../adapter';
import { readingOrder } from './discover';
import { isPrefix } from './ids';
import { ac, type RequirementElement } from './types';

/**
 * The bonds between the format's documents: removes duplicates (the first in the order of Requirements 21.3, 21.4 and
 * 21.7 counts), derives the requirement hierarchy (format-archcentric.md, section 3.4) and warns when there are no
 * requirements or ADRs.
 */
export function link(documents: readonly DocumentContent[]): FormatContent {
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
      if (e.kind === 'decision') continue; // reported with its ADR
      const kind: 'duplicate-requirement' | 'duplicate-adr' | 'duplicate-plan' =
        e.kind === 'requirement'
          ? 'duplicate-requirement'
          : e.kind === 'adr'
            ? 'duplicate-adr'
            : 'duplicate-plan';
      warnings.push({
        kind,
        params: { id: e.id, first: { path: first.path, line: first.line } },
        path: e.path,
        line: e.line,
        element: e.id,
      } as Warning);
    }
  }
  // The decisions of a duplicate ADR belong to the discarded ADR, also in the same file: they are removed too.
  for (const [id, e] of elements) {
    if (ac(e).kind !== 'decision') continue;
    const adr = elements.get(e.parent!);
    const inAdr = adr?.path === e.path && e.lineStart >= adr.lineStart && e.lineEnd <= adr.lineEnd;
    if (!inAdr) elements.delete(id);
  }

  assignParents(elements);

  const all = [...elements.values()].map(ac);
  if (!all.some((e) => e.kind === 'requirement')) {
    warnings.push({ kind: 'missing-requirements', format: true, params: {}, path: '' });
  }
  if (!all.some((e) => e.kind === 'adr')) {
    warnings.push({ kind: 'missing-adrs', format: true, params: {}, path: '' });
  }
  return { elements, warnings };
}

/** The parent of a requirement is the existing requirement with the longest number prefix. */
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
