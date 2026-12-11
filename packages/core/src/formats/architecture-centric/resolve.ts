import type { Element, ProjectContent, Relation } from '../../model/types';
import { CITATION_KIND } from '../../model/types';
import type { AttributeRelation, FormatResolution } from '../adapter';
import { relationType } from './relation-types';
import { isDateAttr, isPriorityAttr, isStatusAttr } from './text';
import { ac } from './types';

/**
 * The relation written in an attribute (format-archcentric.md, section 6.3). Status, priority and date are not
 * relation attributes: the references in the status of a superseded element are `Sostituito da` relations, all others
 * are citations, and in these attributes `Req-N.*` means only `Req-N`. The other attributes are relation attributes.
 */
export function attributeRelation(attribute: string, e: Element): AttributeRelation {
  if (isStatusAttr(attribute)) {
    const superseded = ac(e).kind !== 'decision' && e.status === 'superseded';
    return { kind: superseded ? relationType('Sostituito da') : CITATION_KIND, subtrees: false };
  }
  if (isPriorityAttr(attribute) || isDateAttr(attribute)) {
    return { kind: CITATION_KIND, subtrees: false };
  }
  return { kind: relationType(attribute), subtrees: true };
}

/**
 * An ADR is superseded if it is the target of `Sostituisce` or the source of `Sostituito da`, whatever status it has
 * written (model.md, section 3; format-archcentric.md, section 6.3; ADR-013 D2). A written `superato` status already
 * counts.
 */
export function resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution {
  const { elements } = content;
  const isAdr = (id: string) => {
    const e = elements.get(id);
    return !!e && ac(e).kind === 'adr';
  };
  const statuses = new Map<string, string>();
  for (const r of relations) {
    if (r.type === 'supersedes' && isAdr(r.to)) statuses.set(r.to, 'superseded');
    if (r.type === 'superseded-by' && isAdr(r.from)) statuses.set(r.from, 'superseded');
  }
  return { statuses };
}
