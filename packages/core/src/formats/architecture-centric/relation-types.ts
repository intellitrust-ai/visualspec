// Relation types with a defined meaning and their synonyms (format-archcentric.md, section 6.3).

import { RESERVED_RELATION_TYPES, type RelationKind } from '../../model/types';

/** The known types and their synonyms; the names to show are in the format's dictionary (`describe.ts`). */
const KNOWN: [type: string, names: string[]][] = [
  ['related', ['correlato', 'related']],
  ['depends-on', ['presuppone', 'depends on']],
  ['satisfies', ['soddisfa', 'satisfies']],
  ['implements', ['realizza', 'implements']],
  ['derives-from', ['deriva da', 'derives from', 'derived from']],
  ['refines', ['raffina', 'refines']],
  ['supersedes', ['sostituisce', 'supera', 'supersedes', 'supersede']],
  ['superseded-by', ['sostituito da', 'superato da', 'superata da', 'superseded by']],
];

/** The known types, in the order of format-archcentric.md, section 6.3. */
export const KNOWN_TYPES: readonly string[] = KNOWN.map(([type]) => type);

export const CITATION = 'citation';
export const CONTAINMENT = 'containment';

const normalize = (name: string) =>
  name.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');

const BY_NAME = new Map(
  KNOWN.flatMap(([type, names]) =>
    names.map((n) => [n, { kind: 'typed', type } satisfies RelationKind] as const),
  ),
);

/**
 * The type of a relation, from the name of the relation attribute. For unknown types the type is the name in lower
 * case with spaces replaced by `-` (model.md, section 5), and the written name is the label, the author's text
 * (ADR-013 D2). A name that would give a type with a meaning (`RESERVED_RELATION_TYPES`, e.g. `Superseded-by`,
 * written with the hyphen, or `Citation`) gets the `attribute-` prefix, so it is not mistaken for the relations of
 * that type.
 */
export function relationType(attribute: string): RelationKind {
  const n = normalize(attribute);
  const known = BY_NAME.get(n);
  if (known) return known;
  const type = n.replace(/ /g, '-');
  return {
    kind: 'typed',
    type: RESERVED_RELATION_TYPES.has(type) ? `attribute-${type}` : type,
    label: attribute.trim(),
  };
}
