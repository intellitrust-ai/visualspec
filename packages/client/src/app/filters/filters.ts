import { Injectable, computed, inject, signal } from '@angular/core';
import type { FormatDescription } from '@visualspec/protocol';
import { Format } from '../format/format';

/**
 * The filters of the graph views (Requirement 11). They hold for all views, until the user changes them: they are not
 * part of the place, so going back they stay as chosen. They are kept as excluded values, with the identifiers of the
 * format description (ADR-012 D3): so the default excludes nothing, whatever the format.
 */
export interface FilterState {
  /** Excluded element types. */
  types: readonly string[];
  /** Excluded statuses; `none` is "not given". */
  statuses: readonly string[];
  /** Excluded values of each filterable attribute; `none` is "not given". */
  values: Readonly<Record<string, readonly string[]>>;
  /** Hidden relation types; citations have an option of their own. */
  hiddenTypes: readonly string[];
  citations: boolean;
  external: boolean;
  incoming: boolean;
}

/** The "not given" value of the status and attribute filters. */
export const NONE = 'none';

/** No element excluded, citations hidden (Requirement 11). */
export const DEFAULT_FILTERS: FilterState = {
  types: [],
  statuses: [],
  values: {},
  hiddenTypes: [],
  citations: false,
  external: true,
  incoming: true,
};

/** The types of the type filter: those that are not parts, which follow their container (Requirement 11). */
export function filterTypes(d: FormatDescription | undefined): string[] {
  const parts = new Set(
    (d?.types ?? []).flatMap((t) =>
      (t.contains ?? []).filter((c) => c.bond === 'part').map((c) => c.type),
    ),
  );
  return (d?.types ?? []).map((t) => t.id).filter((id) => !parts.has(id));
}

/**
 * The filters as parameters of `/api/view` (see `ViewResponse` in protocol), only those different from the default,
 * with the values of the format description minus the excluded ones. Relation types are sent as hidden, so a type the
 * client does not know yet stays visible.
 */
export function filterParams(
  f: FilterState,
  d: FormatDescription | undefined,
): Record<string, string> {
  const params: Record<string, string> = {};
  const list = (name: string, all: readonly string[], excluded: readonly string[]) => {
    if (all.some((v) => excluded.includes(v)))
      params[name] = all.filter((v) => !excluded.includes(v)).join(',');
  };
  list('types', filterTypes(d), f.types);
  list('statuses', [...(d?.statuses ?? []).map((s) => s.id), NONE], f.statuses);
  for (const a of d?.attributes ?? []) {
    if (a.filter)
      list(`attribute.${a.id}`, [...a.values.map((v) => v.id), NONE], f.values[a.id] ?? []);
  }
  if (f.hiddenTypes.length) params['hiddenRelationTypes'] = f.hiddenTypes.join(',');
  if (f.citations) params['citations'] = '1';
  if (!f.external) params['external'] = '0';
  if (!f.incoming) params['incoming'] = '0';
  return params;
}

/**
 * How many filter groups differ from the default. Only the exclusions the project's format has count: those left over
 * from another project filter nothing, as in `filterParams`.
 */
export function activeFilters(f: FilterState, d: FormatDescription | undefined): number {
  const excludes = (all: readonly string[], excluded: readonly string[]) =>
    Number(excluded.some((v) => all.includes(v)));
  return (
    excludes(filterTypes(d), f.types) +
    excludes([...(d?.statuses ?? []).map((s) => s.id), NONE], f.statuses) +
    (d?.attributes ?? [])
      .filter((a) => a.filter)
      .reduce(
        (n, a) => n + excludes([...a.values.map((v) => v.id), NONE], f.values[a.id] ?? []),
        0,
      ) +
    Number(f.hiddenTypes.length > 0) +
    Number(f.citations) +
    Number(!f.external) +
    Number(!f.incoming)
  );
}

/** Adds or removes a value from a list. */
export function toggle<T>(list: readonly T[], value: T, on: boolean): T[] {
  const rest = list.filter((v) => v !== value);
  return on ? [...rest, value] : rest;
}

@Injectable({ providedIn: 'root' })
export class ViewFilters {
  readonly state = signal<FilterState>(DEFAULT_FILTERS);
  private readonly format = inject(Format);
  readonly active = computed(() => activeFilters(this.state(), this.format.description()));

  update(change: Partial<FilterState>): void {
    this.state.update((s) => ({ ...s, ...change }));
  }

  reset(): void {
    this.state.set(DEFAULT_FILTERS);
  }
}
