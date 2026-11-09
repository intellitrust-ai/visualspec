import { readAdrFile, readDecisionsFile } from './adr';
import { readPlanFile } from './plans';
import { readRequirementFile, readRequirementsFile } from './requirements';
import { parseDocument } from './structure';
import type { DiscoveredFile, DocumentRead, Warning } from './types';

/**
 * Legge un documento (ADR-006 D3): funzione pura, che non vede gli altri documenti e non lancia eccezioni. Ogni
 * anomalia diventa un avviso con il percorso e la riga (Requisito 14).
 */
export function readDocument(file: DiscoveredFile, text: string): DocumentRead {
  const warnings: Warning[] = [];
  const base = { path: file.path, kind: file.kind, warnings };
  try {
    const p = parseDocument(text);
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
        return {
          ...base,
          elements: readAdrFile(p, file.path, file.number![0]!, warnings).elements,
        };
      case 'plan-file':
        return {
          ...base,
          elements: readPlanFile(p, file.path, file.number![0]!, warnings).elements,
        };
      default: {
        const title = p.headings.find((h) => h.level === 1)?.text;
        return { ...base, ...(title ? { title } : {}), elements: [] };
      }
    }
  } catch (err) {
    // Non deve succedere: se succede, il documento non blocca il resto del progetto (Requisito 14).
    warnings.push({
      kind: 'titolo-non-riconosciuto',
      message: `Errore interno nella lettura del documento: ${(err as Error).message}`,
      path: file.path,
      line: 1,
    });
    return { ...base, elements: [] };
  }
}
