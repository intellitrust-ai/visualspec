// Tipo e intestazione degli elementi del formato architecture-centric (ADR-013 D2; Requisiti 3.1 e 21).

import type { AcKind as ElementKind } from './types';

/**
 * I campi di presentazione di un elemento: il tipo è il tipo interno, che la descrizione del formato spiega
 * (`describe.ts`); l'intestazione è l'identificatore, `D2` per una decisione.
 */
export function presentation(kind: ElementKind, id: string): { type: string; header: string } {
  return { type: kind, header: kind === 'decision' ? id.slice(id.lastIndexOf('/') + 1) : id };
}
