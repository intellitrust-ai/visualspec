// Tipi di relazione con significato definito e i loro sinonimi (format.md, sezione 6.3).

import type { RelationRole } from '@visualspec/protocol';

/** Tipo, nome da mostrare e ruolo di una relazione (ADR-012 D2). */
export interface RelationKind {
  type: string;
  label: string;
  role: RelationRole;
}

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

/** Le citazioni: riferimenti nel testo, o in attributi che non sono di relazione. */
export const CITATION_KIND: RelationKind = { type: CITATION, label: CITATION, role: CITATION };
/** La gerarchia dei requisiti e le decisioni di un ADR. */
export const CONTAINMENT_KIND: RelationKind = {
  type: CONTAINMENT,
  label: CONTAINMENT,
  role: CONTAINMENT,
};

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
 * ruolo è `correlato` (ADR-013 D2).
 */
export function relationType(attribute: string): RelationKind {
  const n = normalize(attribute);
  const known = BY_NAME.get(n);
  if (known) return known;
  return { type: n.replace(/ /g, '-'), label: attribute.trim(), role: 'correlato' };
}
