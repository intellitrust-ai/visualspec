// Tipi di relazione con significato definito e i loro sinonimi (format-archcentric.md, sezione 6.3).

import { RESERVED_RELATION_TYPES, type RelationKind } from '../../model/types';

/** I tipi noti e i loro sinonimi; i nomi da mostrare sono nel dizionario del formato (`describe.ts`). */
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

/** I tipi noti, nell'ordine di format-archcentric.md, sezione 6.3. */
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
 * Il tipo di una relazione, dal nome dell'attributo di relazione. Per i tipi non noti il tipo è il nome in minuscolo
 * con gli spazi sostituiti da `-` (model.md, sezione 5), e il nome scritto è l'etichetta, testo dell'autore (ADR-013
 * D2). Un nome che darebbe un tipo con un significato (`RESERVED_RELATION_TYPES`, es.
 * `Superseded-by`, scritto con il trattino, o `Citation`) prende il prefisso `attribute-`, così non si confonde con
 * le relazioni di quel tipo.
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
