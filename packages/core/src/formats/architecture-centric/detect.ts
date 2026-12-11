import type { Certainty } from '@visualspec/protocol';
import { attributeBlock } from '../../kit/attributes';
import type { LineScanner } from '../../kit/inline';
import type { Parsed } from '../../kit/parse';
import type { DetectInput } from '../adapter';
import { claim } from './discover';
import { adrTitle, requirementTitle } from './text';

/** No references: the shape of the attribute block is enough to recognise it. */
const NO_REFERENCES: LineScanner = { identifiers: () => [], link: () => undefined };

/**
 * Format detection (ADR-013 D4), from the files of the spec folder: certain with a requirement file, a plan file or
 * an `ADR-NNN-*.md`, a `requirements.md` with a requirement heading, a `decisions.md` with an ADR heading, or an
 * `NNNN-*.md` file with the attribute block after the title; possible with only `NNNN-*.md` files without an attribute
 * block.
 */
export function detect(input: DetectInput): Certainty | undefined {
  let specs: Certainty | undefined;
  let decisions: Certainty | undefined;
  const has = (relative: string, level: number, title: (t: string) => unknown) =>
    !!input.parse(relative)?.headings.some((h) => h.level === level && title(h.text));
  for (const relative of input.paths) {
    const c = claim(relative);
    if (!c) continue;
    switch (c.kind) {
      case 'requirement-file':
      case 'plan-file':
        specs = 'certain';
        break;
      case 'requirements':
        if (specs !== 'certain' && has(relative, 2, requirementTitle)) specs = 'certain';
        break;
      case 'decisions':
        if (decisions !== 'certain' && has(relative, 2, adrTitle)) decisions = 'certain';
        break;
      case 'adr-file': {
        if (decisions === 'certain') break;
        const name = relative.split('/').pop()!;
        const p = /^adr-/i.test(name) ? undefined : input.parse(relative);
        decisions = /^adr-/i.test(name) || (p && hasAttributes(p)) ? 'certain' : 'possible';
        break;
      }
    }
  }
  return specs === 'certain' || decisions === 'certain' ? 'certain' : decisions;
}

/** The attribute block right after the level-1 heading (format-archcentric.md, section 4.2). */
function hasAttributes(p: Parsed): boolean {
  const h1 = p.headings.find((h) => h.level === 1);
  return !!h1 && attributeBlock(p, h1, NO_REFERENCES).attributes.length > 0;
}
