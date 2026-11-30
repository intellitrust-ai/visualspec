import type { Parsed } from '../../kit/parse';
import type { DocumentContent, Warning } from '../../model/types';
import { readAdrFile, readDecisionsFile } from './adr';
import { readPlanFile } from './plans';
import { readRequirementFile, readRequirementsFile } from './requirements';
import type { AcClaim, AcDocument } from './types';

/**
 * Legge un documento del formato (ADR-006 D3): funzione pura, che non vede gli altri documenti. Ogni anomalia diventa
 * un avviso con il percorso e la riga in `warnings` (Requisito 14).
 */
export function read(
  file: AcClaim,
  p: Parsed,
  warnings: Warning[],
): Omit<DocumentContent, 'warnings'> {
  const base: Omit<AcDocument, 'warnings'> = {
    path: file.path,
    kind: file.kind,
    elements: [],
    ...(file.number ? { number: file.number } : {}),
    ...(file.area ? { area: file.area } : {}),
  };
  switch (file.kind) {
    case 'requirements': {
      const r = readRequirementsFile(p, file.path, warnings);
      return { ...base, ...(r.title ? { title: r.title } : {}), elements: r.elements };
    }
    case 'requirement-file':
      return {
        ...base,
        elements: readRequirementFile(p, file.path, file.number!, warnings).elements,
      };
    case 'decisions': {
      const r = readDecisionsFile(p, file.path, warnings);
      return { ...base, ...(r.title ? { title: r.title } : {}), elements: r.elements };
    }
    case 'adr-file':
      return { ...base, elements: readAdrFile(p, file.path, file.number![0]!, warnings).elements };
    case 'plan-file':
      return { ...base, elements: readPlanFile(p, file.path, file.number![0]!, warnings).elements };
    default:
      return base;
  }
}
