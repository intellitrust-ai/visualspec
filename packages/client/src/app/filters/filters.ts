import { Injectable, computed, signal } from '@angular/core';
import type { FilterKind, PriorityFilter, StatusFilter } from '@visualspec/protocol';

/**
 * I filtri delle viste grafiche (Requisito 11). Valgono per tutte le viste, finché l'utente non li cambia: non fanno
 * parte del luogo, quindi tornando indietro restano quelli scelti.
 */
export interface FilterState {
  kinds: readonly FilterKind[];
  priorities: readonly PriorityFilter[];
  statuses: readonly StatusFilter[];
  /** Tipi di relazione nascosti; le citazioni hanno un'opzione a parte. */
  hiddenTypes: readonly string[];
  citations: boolean;
  external: boolean;
  incoming: boolean;
}

/** Tutti i ruoli degli elementi (ADR-012 D2): il filtro per tipo li sceglie tutti per impostazione predefinita. */
export const KINDS: readonly FilterKind[] = [
  'gruppo',
  'requisito',
  'registro',
  'decisione',
  'cambiamento',
];

/**
 * Le voci del filtro per tipo (Requisito 11) e i ruoli che ciascuna sceglie: registri e decisioni sono una voce sola.
 * `gruppo` non ha ancora una voce, perché nessun formato letto ha gruppi: resta sempre scelto.
 */
export type KindOption = 'requisito' | 'decisione' | 'cambiamento';
export const KIND_OPTIONS: Record<KindOption, readonly FilterKind[]> = {
  requisito: ['requisito'],
  decisione: ['registro', 'decisione'],
  cambiamento: ['cambiamento'],
};
export const PRIORITIES: readonly PriorityFilter[] = ['alta', 'media', 'bassa', 'nessuna'];
export const STATUSES: readonly StatusFilter[] = [
  'proposto',
  'accettato',
  'in corso',
  'implementato',
  'rifiutato',
  'deprecato',
  'superato',
  'nessuno',
];

/** Nessun elemento escluso, citazioni nascoste (Requisito 11). */
export const DEFAULT_FILTERS: FilterState = {
  kinds: KINDS,
  priorities: PRIORITIES,
  statuses: STATUSES,
  hiddenTypes: [],
  citations: false,
  external: true,
  incoming: true,
};

/**
 * I filtri come parametri di `/api/view` (vedi `ViewResponse` in protocol), solo quelli diversi dal valore
 * predefinito. I tipi di relazione si inviano come nascosti, così un tipo che il client non conosce ancora resta
 * visibile.
 */
export function filterParams(f: FilterState): Record<string, string> {
  const params: Record<string, string> = {};
  const list = <T extends string>(name: string, chosen: readonly T[], all: readonly T[]) => {
    if (chosen.length < all.length) params[name] = all.filter((v) => chosen.includes(v)).join(',');
  };
  list('kinds', f.kinds, KINDS);
  list('priorities', f.priorities, PRIORITIES);
  list('statuses', f.statuses, STATUSES);
  if (f.hiddenTypes.length) params['hiddenRelationTypes'] = f.hiddenTypes.join(',');
  if (f.citations) params['citations'] = '1';
  if (!f.external) params['external'] = '0';
  if (!f.incoming) params['incoming'] = '0';
  return params;
}

/** Quanti gruppi di filtri sono diversi dal valore predefinito. */
export function activeFilters(f: FilterState): number {
  return (
    Number(f.kinds.length < KINDS.length) +
    Number(f.priorities.length < PRIORITIES.length) +
    Number(f.statuses.length < STATUSES.length) +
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
  readonly active = computed(() => activeFilters(this.state()));

  update(change: Partial<FilterState>): void {
    this.state.update((s) => ({ ...s, ...change }));
  }

  reset(): void {
    this.state.set(DEFAULT_FILTERS);
  }
}
