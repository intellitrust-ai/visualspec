// Il formato architecture-centric (ADR-013; format.md): requisiti, ADR e piani con identificatori numerati.

import type { FormatAdapter } from '../adapter';
import { claim } from './discover';
import { read } from './document';
import { link } from './link';
import { documentScanner, identifiersIn } from './references';
import { attributeRelation, resolve } from './resolve';
import type { AcClaim } from './types';
import { views } from './views';

export const architectureCentric: FormatAdapter = {
  id: 'architecture-centric',
  claim,
  read: (file, parsed, warnings) => read(file as AcClaim, parsed, warnings),
  link,
  references: documentScanner,
  identifiers: identifiersIn,
  relation: attributeRelation,
  resolve,
  views,
};

export { linkTarget } from './references';
export { relationType } from './relation-types';
