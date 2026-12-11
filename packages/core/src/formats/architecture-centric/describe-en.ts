// The English texts of the architecture-centric format description (ADR-012 D3; Requirement 18).

import type { Dictionary } from './describe';

export const EN: Dictionary = {
  types: {
    requirement: ['requirement', 'requirements'],
    adr: ['ADR', 'ADRs'],
    decision: ['decision', 'decisions'],
    plan: ['plan', 'plans'],
  },
  relations: {
    related: 'Related',
    'depends-on': 'Depends on',
    satisfies: 'Satisfies',
    implements: 'Implements',
    'derives-from': 'Derives from',
    refines: 'Refines',
    supersedes: 'Supersedes',
    'superseded-by': 'Superseded by',
  },
  statuses: {
    proposed: 'proposed',
    accepted: 'accepted',
    'in-progress': 'in progress',
    implemented: 'implemented',
    rejected: 'rejected',
    deprecated: 'deprecated',
    superseded: 'superseded',
  },
  priority: 'Priority',
  priorities: {
    high: ['high', 'high priority'],
    medium: ['medium', 'medium priority'],
    low: ['low', 'low priority'],
  },
  warnings: {
    'unrecognised-title': {
      by: 'expected',
      texts: {
        requirement: '"{heading}" is not the heading of a requirement: the section is ignored',
        adr: '"{heading}" is not the heading of a numbered ADR: the section is ignored',
      },
    },
    'missing-title': 'The file of {id} has no level-1 heading',
    'number-mismatch': 'The heading says {title}, the file name {file}: {file} applies',
    'extra-level-1-heading':
      'Extra level-1 heading ("{heading}"): it is treated as a level-2 heading',
    'child-outside-file': '{id} is not a descendant of {file}, which names the file',
    'unrecognised-value': {
      by: 'attribute',
      texts: {
        status: 'Unrecognized status: "{value}"',
        priority: 'Unrecognized priority: "{value}"',
      },
    },
    'missing-requirements': 'No requirements found in the specification folder',
    'missing-adrs': 'No ADRs found in the specification folder',
  },
};
