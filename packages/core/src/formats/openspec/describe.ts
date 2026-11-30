// La descrizione del formato OpenSpec (ADR-012 D3, ADR-014 D2, D5, D6) e il suo dizionario, una voce per lingua. I
// termini del formato viaggiano come identificatori inglesi; qui si traducono.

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
      // Il numero delle parti di una change si legge come quello di un ADR: "3 decisioni".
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
      'cambiamento-duplicato': "La change {name} c'è già in {first}: vale quella",
      'proposta-mancante': 'La change {name} non ha proposal.md',
      'rinomina-incompleta': {
        by: 'missing',
        texts: {
          to: 'La rinomina di "{name}" non ha il TO con il nome nuovo: è ignorata',
          from: 'La rinomina verso "{name}" non ha il FROM con il nome di prima: è ignorata',
        },
      },
      'requisito-fuori-da-operazione':
        'Il requisito "{name}" non è in una sezione ADDED, MODIFIED, REMOVED o RENAMED: è ignorato',
      'scenario-livello-errato':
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
      'cambiamento-duplicato': 'The change {name} already exists in {first}: that one applies',
      'proposta-mancante': 'The change {name} has no proposal.md',
      'rinomina-incompleta': {
        by: 'missing',
        texts: {
          to: 'The rename of "{name}" has no TO with the new name: it is ignored',
          from: 'The rename to "{name}" has no FROM with the previous name: it is ignored',
        },
      },
      'requisito-fuori-da-operazione':
        'The requirement "{name}" is not in an ADDED, MODIFIED, REMOVED or RENAMED section: it is ignored',
      'scenario-livello-errato':
        'The scenario "{name}" has a level-{level} heading: OpenSpec only recognises #### Scenario:',
    },
  },
};

/** La descrizione del formato nella lingua chiesta. */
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
        // Una change tocca spesso decine di requisiti in poche capability (ADR-014 D7).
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
