// The description of the OpenSpec format (ADR-012 D3, ADR-014 D2, D5, D6). The format's terms travel as English
// identifiers; their texts in each language are in describe-<language>.ts, one `Dictionary` per supported language.

import type { FormatDescription, Language, WarningText } from '@visualspec/protocol';
import { EN } from './describe-en';
import { IT } from './describe-it';

export interface Dictionary {
  types: Record<
    'capability' | 'requirement' | 'change' | 'design-decision',
    [label: string, plural: string]
  >;
  relations: Record<'adds' | 'modifies' | 'removes' | 'renames', string>;
  statuses: Record<'current' | 'proposed' | 'in-progress' | 'archived', string>;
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
