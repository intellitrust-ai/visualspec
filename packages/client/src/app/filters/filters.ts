import { Injectable, computed, inject, signal } from '@angular/core';
import type { FormatDescription } from '@visualspec/protocol';
import { Format } from '../format/format';

/**
 * I filtri delle viste grafiche (Requisito 11). Valgono per tutte le viste, finché l'utente non li cambia: non fanno
 * parte del luogo, quindi tornando indietro restano quelli scelti. Si tengono come valori esclusi, con gli
 * identificatori della descrizione del formato (ADR-012 D3): così il valore predefinito non esclude niente, qualunque
 * sia il formato.
 */
export interface FilterState {
  /** Tipi di elemento esclusi. */
  types: readonly string[];
  /** Stati esclusi; `none` è "non indicato". */
  statuses: readonly string[];
  /** Valori esclusi di ciascun attributo filtrabile; `none` è "non indicato". */
  values: Readonly<Record<string, readonly string[]>>;
  /** Tipi di relazione nascosti; le citazioni hanno un'opzione a parte. */
  hiddenTypes: readonly string[];
  citations: boolean;
  external: boolean;
  incoming: boolean;
}

/** Il valore "non indicato" dei filtri per stato e per attributo. */
export const NONE = 'none';

/** Nessun elemento escluso, citazioni nascoste (Requisito 11). */
export const DEFAULT_FILTERS: FilterState = {
  types: [],
  statuses: [],
  values: {},
  hiddenTypes: [],
  citations: false,
  external: true,
  incoming: true,
};

/** I tipi del filtro per tipo: quelli che non sono parti, che seguono il loro contenitore (Requisito 11). */
export function filterTypes(d: FormatDescription | undefined): string[] {
  const parts = new Set(
    (d?.types ?? []).flatMap((t) =>
      (t.contains ?? []).filter((c) => c.bond === 'part').map((c) => c.type),
    ),
  );
  return (d?.types ?? []).map((t) => t.id).filter((id) => !parts.has(id));
}

/**
 * I filtri come parametri di `/api/view` (vedi `ViewResponse` in protocol), solo quelli diversi dal valore
 * predefinito, con i valori della descrizione del formato meno quelli esclusi. I tipi di relazione si inviano come
 * nascosti, così un tipo che il client non conosce ancora resta visibile.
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
 * Quanti gruppi di filtri sono diversi dal valore predefinito. Contano solo le esclusioni che il formato del progetto
 * ha: quelle rimaste da un altro progetto non filtrano niente, come in `filterParams`.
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

/** Aggiunge o toglie un valore da un elenco. */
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
