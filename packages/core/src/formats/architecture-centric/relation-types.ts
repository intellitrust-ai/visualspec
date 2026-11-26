// Tipi di relazione con significato definito e i loro sinonimi (format-archcentric.md, sezione 6.3).

import type { RelationRole } from '@visualspec/protocol';
import { RESERVED_RELATION_TYPES, type RelationKind } from '../../model/types';

const KNOWN: [type: RelationRole, label: string, names: string[]][] = [
  ['related', 'Correlato', ['correlato', 'related']],
  ['depends-on', 'Presuppone', ['presuppone', 'depends on']],
  ['satisfies', 'Soddisfa', ['soddisfa', 'satisfies']],
  ['implements', 'Realizza', ['realizza', 'implements']],
  ['derives-from', 'Deriva da', ['deriva da', 'derives from', 'derived from']],
  ['refines', 'Raffina', ['raffina', 'refines']],
  ['supersedes', 'Sostituisce', ['sostituisce', 'supera', 'supersedes', 'supersede']],
  [
    'superseded-by',
    'Sostituito da',
    ['sostituito da', 'superato da', 'superata da', 'superseded by'],
  ],
];

/** I tipi noti, nell'ordine di format-archcentric.md, sezione 6.3. */
export const KNOWN_TYPES: readonly string[] = KNOWN.map(([type]) => type);

export const CITATION = 'citation';
export const CONTAINMENT = 'containment';

const normalize = (name: string) =>
  name.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');

const BY_NAME = new Map(
  KNOWN.flatMap(([type, label, names]) =>
    names.map((n) => [n, { type, label, role: type }] as const),
  ),
);

/**
 * Tipo, nome da mostrare e ruolo di una relazione, dal nome dell'attributo di relazione. Per i tipi non noti il tipo
 * è il nome in minuscolo con gli spazi sostituiti da `-` (model.md, sezione 5), il nome resta quello scritto e il
 * ruolo è `related` (ADR-013 D2). Un nome che darebbe un tipo con un significato (`RESERVED_RELATION_TYPES`, es.
 * `Superseded-by`, scritto con il trattino, o `Citation`) prende il prefisso `attribute-`, così non si confonde con
 * le relazioni di quel tipo.
 */
export function relationType(attribute: string): RelationKind {
  const n = normalize(attribute);
  const known = BY_NAME.get(n);
  if (known) return known;
  const type = n.replace(/ /g, '-');
  return {
    type: RESERVED_RELATION_TYPES.has(type) ? `attribute-${type}` : type,
    label: attribute.trim(),
    role: 'related',
  };
}
