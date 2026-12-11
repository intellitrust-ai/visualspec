import type { ViewOptions } from '@visualspec/protocol';

/**
 * The options of a view from the query parameters, as described in `ViewResponse` (`@visualspec/protocol`). Types,
 * statuses and values are identifiers of the format: one the format does not know chooses nothing.
 */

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
  for (const name of ['citations', 'external', 'incoming'] as const) {
    const v = flag(name);
    if (v !== undefined) options[name] = v;
  }
  for (const name of [
    'without',
    'relationTypes',
    'hiddenRelationTypes',
    'types',
    'statuses',
  ] as const) {
    const v = list(name);
    if (v) options[name] = v;
  }
  for (const [name] of params) {
    if (!name.startsWith('attribute.')) continue;
    const attribute = name.slice('attribute.'.length);
    if (attribute) (options.attributes ??= {})[attribute] = list(name) ?? [];
  }
  return options;
}
