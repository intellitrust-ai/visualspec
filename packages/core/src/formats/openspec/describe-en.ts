// The English texts of the OpenSpec format description (ADR-012 D3; Requirement 18).

import type { Dictionary } from './describe';

export const EN: Dictionary = {
  types: {
    capability: ['capability', 'capabilities'],
    requirement: ['requirement', 'requirements'],
    change: ['change', 'changes'],
    'design-decision': ['design decision', 'decisions'],
  },
  relations: { adds: 'Adds', modifies: 'Modifies', removes: 'Removes', renames: 'Renames' },
  statuses: {
    current: 'current',
    proposed: 'proposed',
    'in-progress': 'in progress',
    archived: 'archived',
  },
  warnings: {
    'duplicate-change': 'The change {name} already exists in {first}: that one applies',
    'missing-proposal': 'The change {name} has no proposal.md',
    'incomplete-rename': {
      by: 'missing',
      texts: {
        to: 'The rename of "{name}" has no TO with the new name: it is ignored',
        from: 'The rename to "{name}" has no FROM with the previous name: it is ignored',
      },
    },
    'requirement-outside-operation':
      'The requirement "{name}" is not in an ADDED, MODIFIED, REMOVED or RENAMED section: it is ignored',
    'wrong-scenario-level':
      'The scenario "{name}" has a level-{level} heading: OpenSpec only recognises #### Scenario:',
  },
};
