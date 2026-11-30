// La descrizione del formato architecture-centric (ADR-012 D3, ADR-013 D2) e il suo dizionario, una voce per lingua.
// I termini del formato viaggiano come identificatori inglesi; qui si traducono.

import type { FormatDescription, Language, WarningText } from '@visualspec/protocol';

interface Dictionary {
  types: Record<'requirement' | 'adr' | 'decision' | 'plan', [label: string, plural: string]>;
  relations: Record<
    | 'related'
    | 'depends-on'
    | 'satisfies'
    | 'implements'
    | 'derives-from'
    | 'refines'
    | 'supersedes'
    | 'superseded-by',
    string
  >;
  statuses: Record<
    | 'proposed'
    | 'accepted'
    | 'in-progress'
    | 'implemented'
    | 'rejected'
    | 'deprecated'
    | 'superseded',
    string
  >;
  priority: string;
  priorities: Record<'high' | 'medium' | 'low', [label: string, short: string]>;
  warnings: Record<string, WarningText>;
}

const DICTIONARY: Record<Language, Dictionary> = {
  it: {
    types: {
      requirement: ['requisito', 'requisiti'],
      adr: ['ADR', 'ADR'],
      decision: ['decisione', 'decisioni'],
      plan: ['piano', 'piani'],
    },
    relations: {
      related: 'Correlato',
      'depends-on': 'Presuppone',
      satisfies: 'Soddisfa',
      implements: 'Realizza',
      'derives-from': 'Deriva da',
      refines: 'Raffina',
      supersedes: 'Sostituisce',
      'superseded-by': 'Sostituito da',
    },
    statuses: {
      proposed: 'proposto',
      accepted: 'accettato',
      'in-progress': 'in corso',
      implemented: 'implementato',
      rejected: 'rifiutato',
      deprecated: 'deprecato',
      superseded: 'superato',
    },
    priority: 'Priorità',
    priorities: {
      high: ['alta', 'priorità alta'],
      medium: ['media', 'priorità media'],
      low: ['bassa', 'priorità bassa'],
    },
    warnings: {
      'titolo-non-riconosciuto': {
        by: 'expected',
        texts: {
          requirement: '"{heading}" non è il titolo di un requisito: la sezione è ignorata',
          adr: '"{heading}" non è il titolo di un ADR con il suo numero: la sezione è ignorata',
        },
      },
      'titolo-mancante': 'Il file di {id} non ha un titolo di livello 1',
      'numero-diverso': 'Il titolo indica {title}, il nome del file {file}: vale {file}',
      'titolo-livello-1-in-piu':
        'Titolo di livello 1 in più ("{heading}"): è trattato come titolo di livello 2',
      'figlio-fuori-dal-file': '{id} non è un discendente di {file}, che dà il nome al file',
      'valore-non-riconosciuto': {
        by: 'attribute',
        texts: {
          status: 'Stato non riconosciuto: "{value}"',
          priority: 'Priorità non riconosciuta: "{value}"',
        },
      },
      'requisiti-mancanti': 'Nessun requisito trovato nella cartella delle specifiche',
      'adr-mancanti': 'Nessun ADR trovato nella cartella delle specifiche',
    },
  },
  en: {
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
      'titolo-non-riconosciuto': {
        by: 'expected',
        texts: {
          requirement: '"{heading}" is not the heading of a requirement: the section is ignored',
          adr: '"{heading}" is not the heading of a numbered ADR: the section is ignored',
        },
      },
      'titolo-mancante': 'The file of {id} has no level-1 heading',
      'numero-diverso': 'The heading says {title}, the file name {file}: {file} applies',
      'titolo-livello-1-in-piu':
        'Extra level-1 heading ("{heading}"): it is treated as a level-2 heading',
      'figlio-fuori-dal-file': '{id} is not a descendant of {file}, which names the file',
      'valore-non-riconosciuto': {
        by: 'attribute',
        texts: {
          status: 'Unrecognized status: "{value}"',
          priority: 'Unrecognized priority: "{value}"',
        },
      },
      'requisiti-mancanti': 'No requirements found in the specification folder',
      'adr-mancanti': 'No ADRs found in the specification folder',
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
  const relation = (id: keyof Dictionary['relations']) => ({ id, label: d.relations[id] });
  return {
    name: 'architecture-centric',
    types: [
      {
        ...type('requirement'),
        contains: [{ type: 'requirement', bond: 'autonomous' }],
        accent: 'blue',
      },
      { ...type('adr'), contains: [{ type: 'decision', bond: 'part' }], accent: 'brown' },
      { ...type('decision'), accent: 'tan' },
      { ...type('plan'), accent: 'green' },
    ],
    relationTypes: [
      { ...relation('related'), accent: 'blue' },
      { ...relation('depends-on'), accent: 'purple', stroke: 'dashed' },
      { ...relation('satisfies'), accent: 'green' },
      { ...relation('implements'), accent: 'teal' },
      { ...relation('derives-from'), accent: 'orange' },
      { ...relation('refines'), accent: 'olive', stroke: 'dashed' },
      { ...relation('supersedes'), accent: 'gray', stroke: 'dash-dot' },
      { ...relation('superseded-by'), accent: 'gray', stroke: 'dash-dot' },
    ],
    otherRelation: { accent: 'blue' },
    statuses: [
      { id: 'proposed', label: d.statuses.proposed, tone: 'proposed' },
      { id: 'accepted', label: d.statuses.accepted, tone: 'accepted' },
      { id: 'in-progress', label: d.statuses['in-progress'], tone: 'in-progress' },
      { id: 'implemented', label: d.statuses.implemented, tone: 'done' },
      { id: 'rejected', label: d.statuses.rejected, tone: 'rejected' },
      { id: 'deprecated', label: d.statuses.deprecated, tone: 'deprecated' },
      { id: 'superseded', label: d.statuses.superseded, tone: 'superseded' },
    ],
    attributes: [
      {
        id: 'priority',
        label: d.priority,
        types: ['requirement'],
        filter: true,
        node: true,
        values: (['high', 'medium', 'low'] as const).map((id) => ({
          id,
          label: d.priorities[id][0],
          short: d.priorities[id][1],
          accent: ({ high: 'red', medium: 'orange', low: 'steel' } as const)[id],
        })),
      },
    ],
    warnings: d.warnings,
  };
}
