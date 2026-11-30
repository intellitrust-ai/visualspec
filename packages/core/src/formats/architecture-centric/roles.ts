// Ruolo, tipo del formato e intestazione degli elementi del formato architecture-centric (ADR-012 D2, ADR-013 D2;
// Requisiti 3.1 e 21).

import type { ElementRole, FormatType } from '@visualspec/protocol';
import type { AcKind as ElementKind } from './types';

const ROLE: Record<ElementKind, ElementRole> = {
  requirement: 'requirement',
  adr: 'record',
  decision: 'decision',
  plan: 'change',
};

const FORMAT_TYPE: Record<ElementKind, FormatType> = {
  requirement: { id: 'requirement', label: { it: 'Requisito', en: 'Requirement' } },
  adr: { id: 'adr', label: { it: 'ADR', en: 'ADR' } },
  decision: { id: 'decision', label: { it: 'Decisione', en: 'Decision' } },
  plan: { id: 'plan', label: { it: 'Piano', en: 'Plan' } },
};

/** I campi di presentazione di un elemento: l'intestazione è l'identificatore, `D2` per una decisione. */
export function presentation(
  kind: ElementKind,
  id: string,
): { role: ElementRole; formatType: FormatType; header: string } {
  return {
    role: ROLE[kind],
    formatType: FORMAT_TYPE[kind],
    header: kind === 'decision' ? id.slice(id.lastIndexOf('/') + 1) : id,
  };
}
