// The description of the architecture-centric format (ADR-012 D3, ADR-013 D2). The format's terms travel as English
// identifiers; their texts in each language are in describe-<language>.ts, one `Dictionary` per supported language.

import type { FormatDescription, Language, WarningText } from '@visualspec/protocol';
import { EN } from './describe-en';
import { IT } from './describe-it';

export interface Dictionary {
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

const DICTIONARY: Record<Language, Dictionary> = { it: IT, en: EN };

/** The format description in the requested language. */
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
