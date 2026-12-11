import { httpResource } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { SearchResponse, SearchResult } from '@visualspec/protocol';
import { Live, onNotice } from '../live/live';

/** Wait after the last key before searching. */
const DEBOUNCE_MS = 200;

/**
 * The text search over the whole project (Requirement 11). The results stay until the searched text changes: the
 * graph view and the file list highlight them.
 */
@Injectable({ providedIn: 'root' })
export class Search {
  /** The text typed in the box. */
  readonly query = signal('');
  /** The searched text: the typed one, when typing stops. */
  private readonly searched = signal('');

  private readonly resource = httpResource<SearchResponse>(() => {
    const q = this.searched();
    return q ? { url: '/api/search', params: { q } } : undefined;
  });

  readonly loading = computed(() => !!this.searched() && this.resource.isLoading());
  /** The search for the typed text is over: `results` are its own (even if none, or if the request failed). */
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
  /** The elements found, to highlight in the graph view. */
  readonly ids = computed<ReadonlySet<string>>(() => new Set(this.results().map((r) => r.id)));
  /** The files that contain results and the ADRs found or with decisions found, for the file list. */
  readonly places = computed(() => matchedPlaces(this.results()));

  constructor() {
    // The documents changed on disk: the search in progress is repeated (ADR-008 D4).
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

  /** Searches the typed text at once, without waiting for the pause. */
  flush(): void {
    this.searched.set(this.query().trim());
  }

  clear(): void {
    this.query.set('');
  }
}

/**
 * The paths of the files and the views of the elements that contain results: the entry of an element listed under its
 * document (an ADR of `decisions.md`, a requirement of `requirements.md`) is marked also for a result in one of its
 * parts or children, because a result's view is that of its outermost element.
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
