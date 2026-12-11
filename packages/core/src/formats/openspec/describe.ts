// The description of the OpenSpec format (ADR-012 D3, ADR-014 D2, D5, D6) and its dictionary, one entry per language.
// The format's terms travel as English identifiers; here they are translated.

import type { FormatDescription, Language, WarningText } from '@visualspec/protocol';

interface Dictionary {
  types: Record<
    'capability' | 'requirement' | 'change' | 'design-decision',
    [label: string, plural: string]
  >;
  relations: Record<'adds' | 'modifies' | 'removes' | 'renames', string>;
  statuses: Record<'current' | 'proposed' | 'in-progress' | 'archived', string>;
  warnings: Record<string, WarningText>;
}

const DICTIONARY: Record<Language, Dictionary> = {
  it: {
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
  },
  en: {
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
  },
};

/** The format description in the requested language. */
export function describe(language: Language): FormatDescription {
  const d = DICTIONARY[language];
  const type = (id: keyof Dictionary['types']) => ({
    id,
    label: d.types[id][0],
    plural: d.types[id][1],
  });
  return {
    name: 'OpenSpec',
    types: [
      {
        ...type('capability'),
        contains: [{ type: 'requirement', bond: 'autonomous' }],
        accent: 'violet',
      },
      { ...type('requirement'), accent: 'blue' },
      {
        ...type('change'),
        contains: [{ type: 'design-decision', bond: 'part' }],
        // A change often touches dozens of requirements in a few capabilities (ADR-014 D7).
        gathers: ['requirement'],
        accent: 'green',
      },
      { ...type('design-decision'), accent: 'tan' },
    ],
    relationTypes: (['adds', 'modifies', 'removes', 'renames'] as const).map((id) => ({
      id,
      label: d.relations[id],
      accent: 'amber',
      stroke: 'short-dashed',
    })),
    otherRelation: { accent: 'blue' },
    statuses: [
      { id: 'current', label: d.statuses.current, tone: 'done' },
      { id: 'proposed', label: d.statuses.proposed, tone: 'proposed' },
      { id: 'in-progress', label: d.statuses['in-progress'], tone: 'in-progress' },
      { id: 'archived', label: d.statuses.archived, tone: 'done' },
    ],
    attributes: [],
    warnings: d.warnings,
  };
}
