// The Italian texts of the OpenSpec format description (ADR-012 D3; Requirement 18).

import type { Dictionary } from './describe';

export const IT: Dictionary = {
  types: {
    capability: ['capability', 'capability'],
    requirement: ['requisito', 'requisiti'],
    change: ['change', 'change'],
    // The number of a change's parts reads like that of an ADR: "3 decisioni".
    'design-decision': ['decisione di design', 'decisioni'],
  },
  relations: { adds: 'Aggiunge', modifies: 'Modifica', removes: 'Rimuove', renames: 'Rinomina' },
  statuses: {
    current: 'in vigore',
    proposed: 'proposto',
    'in-progress': 'in corso',
    archived: 'archiviata',
  },
  warnings: {
    'duplicate-change': "La change {name} c'è già in {first}: vale quella",
    'missing-proposal': 'La change {name} non ha proposal.md',
    'incomplete-rename': {
      by: 'missing',
      texts: {
        to: 'La rinomina di "{name}" non ha il TO con il nome nuovo: è ignorata',
        from: 'La rinomina verso "{name}" non ha il FROM con il nome di prima: è ignorata',
      },
    },
    'requirement-outside-operation':
      'Il requisito "{name}" non è in una sezione ADDED, MODIFIED, REMOVED o RENAMED: è ignorato',
    'wrong-scenario-level':
      'Lo scenario "{name}" ha un titolo di livello {level}: OpenSpec riconosce solo #### Scenario:',
  },
};
