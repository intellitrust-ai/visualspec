import type { FormatDescription } from '@visualspec/protocol';

/**
 * A fake format, different from those the application reads (PLAN-3, stage 3): recipes made of steps, ingredients and
 * a `usa` relation. The client shows it, filters it and gives its warnings only from this description, without entries
 * in its dictionary: it is the proof that the presentation knows no format (ADR-012 D3).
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
  warnings: { 'step-without-time': 'Il passo {passo} non dice quanto dura' },
};
