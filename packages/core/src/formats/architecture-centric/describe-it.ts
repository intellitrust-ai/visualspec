// The Italian texts of the architecture-centric format description (ADR-012 D3; Requirement 18).

import type { Dictionary } from './describe';

export const IT: Dictionary = {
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
    'unrecognised-title': {
      by: 'expected',
      texts: {
        requirement: '"{heading}" non è il titolo di un requisito: la sezione è ignorata',
        adr: '"{heading}" non è il titolo di un ADR con il suo numero: la sezione è ignorata',
      },
    },
    'missing-title': 'Il file di {id} non ha un titolo di livello 1',
    'number-mismatch': 'Il titolo indica {title}, il nome del file {file}: vale {file}',
    'extra-level-1-heading':
      'Titolo di livello 1 in più ("{heading}"): è trattato come titolo di livello 2',
    'child-outside-file': '{id} non è un discendente di {file}, che dà il nome al file',
    'unrecognised-value': {
      by: 'attribute',
      texts: {
        status: 'Stato non riconosciuto: "{value}"',
        priority: 'Priorità non riconosciuta: "{value}"',
      },
    },
    'missing-requirements': 'Nessun requisito trovato nella cartella delle specifiche',
    'missing-adrs': 'Nessun ADR trovato nella cartella delle specifiche',
  },
};
