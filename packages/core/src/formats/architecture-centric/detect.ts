import type { Certainty, FormatCategory } from '@visualspec/protocol';
import { attributeBlock } from '../../kit/attributes';
import type { LineScanner } from '../../kit/inline';
import type { Parsed } from '../../kit/parse';
import type { DetectInput } from '../adapter';
import { claim } from './discover';
import { adrTitle, requirementTitle } from './text';

const BOTH: ReadonlySet<FormatCategory> = new Set(['specifications', 'architecture-decisions']);

/** Nessun riferimento: per riconoscere il blocco di attributi basta la sua forma. */
const NO_REFERENCES: LineScanner = { identifiers: () => [], link: () => undefined };

/**
 * Il riconoscimento del formato (ADR-013 D4), dai file della cartella delle specifiche. Specifiche: certo con un file
 * di requisito o di piano, o un `requirements.md` con un titolo di requisito. Decisioni architetturali: certo con un
 * file `ADR-NNN-*.md`, un `decisions.md` con un titolo di ADR, o un file `NNNN-*.md` con il blocco di attributi dopo
 * il titolo; possibile con i soli file `NNNN-*.md` senza blocco di attributi.
 */
export function detect(input: DetectInput): Partial<Record<FormatCategory, Certainty>> {
  let specs: Certainty | undefined;
  let decisions: Certainty | undefined;
  const has = (relative: string, level: number, title: (t: string) => unknown) =>
    !!input.parse(relative)?.headings.some((h) => h.level === level && title(h.text));
  for (const relative of input.paths) {
    const c = claim(relative, BOTH);
    if (!c) continue;
    switch (c.kind) {
      case 'requirement-file':
      case 'plan-file':
        specs = 'certo';
        break;
      case 'requirements':
        if (specs !== 'certo' && has(relative, 2, requirementTitle)) specs = 'certo';
        break;
      case 'decisions':
        if (decisions !== 'certo' && has(relative, 2, adrTitle)) decisions = 'certo';
        break;
      case 'adr-file': {
        if (decisions === 'certo') break;
        const name = relative.split('/').pop()!;
        const p = /^adr-/i.test(name) ? undefined : input.parse(relative);
        decisions = /^adr-/i.test(name) || (p && hasAttributes(p)) ? 'certo' : 'possibile';
        break;
      }
    }
  }
  return {
    ...(specs ? { specifications: specs } : {}),
    ...(decisions ? { 'architecture-decisions': decisions } : {}),
  };
}

/** Il blocco di attributi subito dopo il titolo di livello 1 (format-archcentric.md, sezione 4.2). */
function hasAttributes(p: Parsed): boolean {
  const h1 = p.headings.find((h) => h.level === 1);
  return !!h1 && attributeBlock(p, h1, NO_REFERENCES).attributes.length > 0;
}
