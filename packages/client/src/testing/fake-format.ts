import type { FormatDescription } from '@visualspec/protocol';

/**
 * Un formato finto, diverso da quelli che l'applicazione legge (PLAN-3, tappa 3): ricette fatte di passi, ingredienti
 * e una relazione `usa`. Il client lo mostra, lo filtra e ne dà gli avvisi solo da questa descrizione, senza voci nel
 * suo dizionario: è la prova che la presentazione non conosce nessun formato (ADR-012 D3).
 */
export const FAKE_FORMAT: FormatDescription = {
  name: 'Ricettario',
  types: [
    {
      id: 'ricetta',
      label: 'ricetta',
      plural: 'ricette',
      contains: [{ type: 'passo', bond: 'part' }],
      accent: 'orange',
    },
    { id: 'passo', label: 'passo', plural: 'passi', accent: 'olive' },
    {
      id: 'dispensa',
      label: 'dispensa',
      plural: 'dispense',
      contains: [{ type: 'ingrediente', bond: 'autonomous' }],
      accent: 'violet',
    },
    { id: 'ingrediente', label: 'ingrediente', plural: 'ingredienti', accent: 'teal' },
  ],
  relationTypes: [{ id: 'usa', label: 'Usa', accent: 'green', stroke: 'dashed' }],
  otherRelation: { accent: 'steel' },
  statuses: [
    { id: 'bozza', label: 'in bozza', tone: 'proposed' },
    { id: 'collaudata', label: 'collaudata', tone: 'done' },
    { id: 'scartata', label: 'scartata', tone: 'rejected' },
  ],
  attributes: [
    {
      id: 'difficolta',
      label: 'Difficoltà',
      types: ['ricetta'],
      filter: true,
      node: true,
      values: [
        { id: 'facile', label: 'facile', short: 'si fa in fretta', accent: 'steel' },
        { id: 'difficile', label: 'difficile', accent: 'red' },
      ],
    },
  ],
  warnings: { 'passo-senza-tempo': 'Il passo {passo} non dice quanto dura' },
};
