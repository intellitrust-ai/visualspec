import { httpResource } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { SearchResponse, SearchResult } from '@visualspec/protocol';
import { Live, onNotice } from '../live/live';

/** Attesa dopo l'ultimo tasto prima di cercare. */
const DEBOUNCE_MS = 200;

/**
 * La ricerca testuale su tutto il progetto (Requisito 11). I risultati restano finché il testo cercato non cambia:
 * la vista grafica e l'elenco dei file li evidenziano.
 */
@Injectable({ providedIn: 'root' })
export class Search {
  /** Il testo scritto nella casella. */
  readonly query = signal('');
  /** Il testo cercato: quello scritto, quando si smette di scrivere. */
  private readonly searched = signal('');

  private readonly resource = httpResource<SearchResponse>(() => {
    const q = this.searched();
    return q ? { url: '/api/search', params: { q } } : undefined;
  });

  readonly loading = computed(() => !!this.searched() && this.resource.isLoading());
  /** La ricerca del testo scritto è conclusa: `results` sono i suoi (anche se nessuno, o se la richiesta è fallita). */
  readonly settled = computed(() => {
    const q = this.query().trim();
    if (!q || this.searched() !== q || this.resource.isLoading()) return false;
    return this.resource.hasValue() ? this.resource.value().query === q : !!this.resource.error();
  });
  readonly results = computed<SearchResult[]>(() => {
    const q = this.searched();
    if (!q || !this.resource.hasValue()) return [];
    const r = this.resource.value();
    return r.query === q ? r.results : [];
  });
  /** Gli elementi trovati, da evidenziare nella vista grafica. */
  readonly ids = computed<ReadonlySet<string>>(() => new Set(this.results().map((r) => r.id)));
  /** I file che contengono risultati e gli ADR trovati o con decisioni trovate, per l'elenco dei file. */
  readonly places = computed(() => matchedPlaces(this.results()));

  constructor() {
    // I documenti sono cambiati sul disco: la ricerca in corso si ripete (ADR-008 D4).
    onNotice(inject(Live).documents, () => {
      if (this.searched()) this.resource.reload();
    });
    effect((onCleanup) => {
      const q = this.query().trim();
      if (!q) {
        this.searched.set('');
        return;
      }
      const timer = setTimeout(() => this.searched.set(q), DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** Cerca subito il testo scritto, senza attendere la pausa. */
  flush(): void {
    this.searched.set(this.query().trim());
  }

  clear(): void {
    this.query.set('');
  }
}

/**
 * I percorsi dei file e le viste degli elementi che contengono risultati: la voce di un elemento elencato sotto il suo
 * documento (un ADR di `decisions.md`, un requisito di `requirements.md`) si segnala anche per un risultato in una sua
 * parte o in un suo figlio, perché la vista di un risultato è quella del suo elemento più esterno.
 */
export function matchedPlaces(results: readonly SearchResult[]): {
  paths: ReadonlySet<string>;
  elements: ReadonlySet<string>;
} {
  const paths = new Set<string>();
  const elements = new Set<string>();
  for (const r of results) {
    if (r.path) paths.add(r.path);
    elements.add(r.view);
  }
  return { paths, elements };
}
