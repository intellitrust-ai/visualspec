// Type and header of the architecture-centric format's elements (ADR-013 D2; Requirements 3.1 and 21).

import type { AcKind as ElementKind } from './types';

/**
 * The presentation fields of an element: the type is the internal type, which the format description explains
 * (`describe.ts`); the header is the identifier, `D2` for a decision.
 */
export function presentation(kind: ElementKind, id: string): { type: string; header: string } {
  return { type: kind, header: kind === 'decision' ? id.slice(id.lastIndexOf('/') + 1) : id };
}
