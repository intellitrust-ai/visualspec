// Tipi di relazione con significato definito e i loro sinonimi (format.md, sezione 6.3).

import type { RelationRole } from '@visualspec/protocol';
import { CITATION_KIND, CONTAINMENT_KIND, type RelationKind } from '../../model/types';

const KNOWN: [type: RelationRole, label: string, names: string[]][] = [
  ['correlato', 'Correlato', ['correlato', 'related']],
  ['presuppone', 'Presuppone', ['presuppone', 'depends on']],
  ['soddisfa', 'Soddisfa', ['soddisfa', 'satisfies']],
  ['realizza', 'Realizza', ['realizza', 'implements']],
  ['deriva-da', 'Deriva da', ['deriva da', 'derives from', 'derived from']],
  ['raffina', 'Raffina', ['raffina', 'refines']],
  ['sostituisce', 'Sostituisce', ['sostituisce', 'supera', 'supersedes', 'supersede']],
  [
    'sostituito-da',
    'Sostituito da',
    ['sostituito da', 'superato da', 'superata da', 'superseded by'],
  ],
];

/** I tipi noti, nell'ordine di format.md, sezione 6.3. */
export const KNOWN_TYPES: readonly string[] = KNOWN.map(([type]) => type);

export const CITATION = 'citazione';
export const CONTAINMENT = 'contenimento';
const RESERVED: ReadonlySet<string> = new Set([CITATION_KIND.type, CONTAINMENT_KIND.type]);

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
 * ruolo è `correlato` (ADR-013 D2). Un nome che coincide con `citazione` o `contenimento` prende il prefisso
 * `attributo-`, così non si confonde con le citazioni e i contenimenti.
 */
export function relationType(attribute: string): RelationKind {
  const n = normalize(attribute);
  const known = BY_NAME.get(n);
  if (known) return known;
  const type = n.replace(/ /g, '-');
  return {
    type: RESERVED.has(type) ? `attributo-${type}` : type,
    label: attribute.trim(),
    role: 'correlato',
  };
}
