// Il formato architecture-centric (ADR-013; format-archcentric.md): requisiti, ADR e piani con identificatori numerati.

import type { FormatAdapter } from '../adapter';
import { describe } from './describe';
import { detect } from './detect';
import { claim } from './discover';
import { read } from './document';
import { link } from './link';
import { documentScanner, identifiersIn } from './references';
import { attributeRelation, resolve } from './resolve';
import type { AcClaim } from './types';
import { views } from './views';

export const architectureCentric: FormatAdapter = {
  id: 'architecture-centric',
  name: 'architecture-centric',
  // La cartella delle specifiche (format-archcentric.md, sezione 1; ADR-013 D3).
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
  views,
};

export { linkTarget } from './references';
export { relationType } from './relation-types';
