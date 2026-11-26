import type { Element, ProjectContent, Relation } from '../../model/types';
import { CITATION_KIND } from '../../model/types';
import type { AttributeRelation, FormatResolution } from '../adapter';
import { relationType } from './relation-types';
import { isDateAttr, isPriorityAttr, isStatusAttr } from './text';
import { ac } from './types';

/**
 * La relazione scritta in un attributo (format-archcentric.md, sezione 6.3). Stato, priorità e data non sono attributi di
 * relazione: i riferimenti dello stato di un elemento superato sono relazioni `Sostituito da`, tutti gli altri sono
 * citazioni, e in questi attributi `Req-N.*` indica solo `Req-N`. Gli altri attributi sono attributi di relazione.
 */
export function attributeRelation(attribute: string, e: Element): AttributeRelation {
  if (isStatusAttr(attribute)) {
    const superseded = ac(e).kind !== 'decision' && e.status === 'superato';
    return { kind: superseded ? relationType('Sostituito da') : CITATION_KIND, subtrees: false };
  }
  if (isPriorityAttr(attribute) || isDateAttr(attribute)) {
    return { kind: CITATION_KIND, subtrees: false };
  }
  return { kind: relationType(attribute), subtrees: true };
}

/**
 * Un ADR è superato se il suo stato è `superato`, se è la destinazione di `Sostituisce` o se è l'origine di
 * `Sostituito da` (model.md, sezione 3; format-archcentric.md, sezione 6.3).
 */
export function resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution {
  const { elements } = content;
  const isAdr = (id: string) => {
    const e = elements.get(id);
    return !!e && ac(e).kind === 'adr';
  };
  const superseded = new Set<string>();
  for (const e of elements.values())
    if (isAdr(e.id) && e.status === 'superato') superseded.add(e.id);
  for (const r of relations) {
    if (r.type === 'supersedes' && isAdr(r.to)) superseded.add(r.to);
    if (r.type === 'superseded-by' && isAdr(r.from)) superseded.add(r.from);
  }
  return { superseded };
}
