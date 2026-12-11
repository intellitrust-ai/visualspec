// The architecture-centric format (ADR-013; format-archcentric.md): requirements, ADRs and plans with numbered identifiers.

import type { FormatAdapter } from '../adapter';
import { describe } from './describe';
import { detect } from './detect';
import { claim } from './discover';
import { read } from './document';
import { link } from './link';
import { documentScanner, identifiersIn } from './references';
import { attributeRelation, resolve } from './resolve';
import type { AcClaim } from './types';

export const architectureCentric: FormatAdapter = {
  id: 'architecture-centric',
  name: 'architecture-centric',
  // The spec folder (format-archcentric.md, section 1; ADR-013 D3).
  root: (specRoot) => specRoot,
  describe,
  detect,
  claim,
  read: (file, parsed, warnings) => read(file as AcClaim, parsed, warnings),
  link,
  references: (document) => documentScanner(document),
  identifiers: identifiersIn,
  relation: attributeRelation,
  resolve,
};

export { linkTarget } from './references';
export { relationType } from './relation-types';
