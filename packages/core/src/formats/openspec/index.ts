// The OpenSpec format (ADR-014): capabilities with their requirements, changes with proposal, design, tasks and deltas.

import { CITATION_KIND } from '../../model/types';
import type { FormatAdapter } from '../adapter';
import { describe } from './describe';
import { claim, detect, root } from './discover';
import { link } from './link';
import { read } from './read';
import { documentScanner } from './references';
import type { OsClaim } from './types';

export const openspec: FormatAdapter = {
  id: 'openspec',
  name: 'OpenSpec',
  root,
  describe,
  detect,
  claim,
  read: (file, parsed, warnings) => read(file as OsClaim, parsed, warnings),
  link: (documents) => link(documents),
  references: documentScanner,
  // No identifiers to write in the text (ADR-014 D3): search finds the elements by name.
  identifiers: () => [],
  // No attributes: relations come from the deltas (ADR-014 D5).
  relation: () => ({ kind: CITATION_KIND, subtrees: false }),
  resolve: () => ({ statuses: new Map() }),
};
