import type { FilterKind, PriorityFilter, StatusFilter, ViewOptions } from '@visualspec/protocol';

/** Le opzioni di una vista dai parametri dell'indirizzo, come descritto in `ViewResponse` (`@visualspec/protocol`). */

const KINDS: readonly FilterKind[] = [
  'gruppo',
  'requisito',
  'registro',
  'decisione',
  'cambiamento',
];
const PRIORITIES: readonly PriorityFilter[] = ['alta', 'media', 'bassa', 'nessuna'];
const STATUSES: readonly StatusFilter[] = [
  'proposto',
  'accettato',
  'in corso',
  'implementato',
  'rifiutato',
  'deprecato',
  'superato',
  'nessuno',
];

/** Altri nomi accettati per un parametro; se compaiono entrambi vale il nome principale. */
const SYNONYMS: Partial<Record<keyof ViewOptions, string>> = { adrs: 'decisions' };

export function viewOptions(params: URLSearchParams): ViewOptions {
  const options: ViewOptions = {};
  const flag = (name: string) => {
    const v = params.get(name);
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
    return undefined;
  };
  const list = (name: string) => {
    const v = params.get(name);
    return v === null
      ? undefined
      : v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
  };
  const known = <T extends string>(name: string, values: readonly T[]) =>
    list(name)?.filter((s): s is T => (values as readonly string[]).includes(s));

  for (const name of [
    'requirements',
    'adrs',
    'plans',
    'citations',
    'external',
    'incoming',
  ] as const) {
    const synonym = SYNONYMS[name];
    const v = flag(name) ?? (synonym ? flag(synonym) : undefined);
    if (v !== undefined) options[name] = v;
  }
  const relationTypes = list('relationTypes');
  if (relationTypes) options.relationTypes = relationTypes;
  const hiddenRelationTypes = list('hiddenRelationTypes');
  if (hiddenRelationTypes) options.hiddenRelationTypes = hiddenRelationTypes;
  const kinds = known('kinds', KINDS);
  if (kinds) options.kinds = kinds;
  const priorities = known('priorities', PRIORITIES);
  if (priorities) options.priorities = priorities;
  const statuses = known('statuses', STATUSES);
  if (statuses) options.statuses = statuses;
  return options;
}
