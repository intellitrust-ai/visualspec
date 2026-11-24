// Il formato OpenSpec (ADR-014): capability con i loro requisiti, change con proposta, design, compiti e delta.

import { CITATION_KIND } from '../../model/types';
import type { FormatAdapter } from '../adapter';
import { claim, detect, ROOT } from './discover';
import { link } from './link';
import { read } from './read';
import { documentScanner, locate } from './references';
import type { OsClaim } from './types';
import { views } from './views';

export const openspec: FormatAdapter = {
  id: 'openspec',
  name: 'OpenSpec',
  categories: ['specifiche'],
  root: () => ROOT,
  detect,
  claim,
  read: (file, parsed, warnings) => read(file as OsClaim, parsed, warnings),
  link: (documents) => link(documents),
  references: documentScanner,
  locate,
  // Niente identificatori da scrivere nel testo (ADR-014 D3): la ricerca trova gli elementi per nome.
  identifiers: () => [],
  // Niente attributi: le relazioni vengono dalle delta (ADR-014 D5).
  relation: () => ({ kind: CITATION_KIND, subtrees: false }),
  resolve: () => ({ superseded: new Set() }),
  views,
};
