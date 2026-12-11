import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { ViewId } from '@visualspec/protocol';
import type { Viewport } from './graph/diagram';

/**
 * The overview options (Requirement 3): the element types it excludes, as format identifiers. The client offers one per
 * type that is not a part.
 */
export interface OverviewOptions {
  without: string[];
}

/** Where the user is: a graph view, or a document (Requirement 4). */
export interface Place {
  mode: 'graph' | 'document';
  /** The graph view; for a document with a graph view, the one of the Graph / Document switch. */
  view?: ViewId;
  /** The open file, if known. */
  path?: string;
  /** Element to select and centre (Requirements 4 and 10). */
  focus?: string;
  /** Line of the document to show, from 1, when there is no element (e.g. coming from a warning, Requirement 14). */
  line?: number;
  /** Only for the overview. */
  overview?: OverviewOptions;
  /** A diagram block of the document, from 0: the document view shows it (ADR-004 D1). */
  diagram?: number;
  /** The `diagram` block is open in the diagram editor (ADR-004 D1). */
  edit?: boolean;
}

export const ALL_OVERVIEW: OverviewOptions = { without: [] };

/**
 * The overview options as parameters: the excluded types in `without`, comma separated, if there are any. It is the
 * same form for the page address and for `/api/view` (see `ViewResponse` in protocol).
 */
export function overviewParams(o: OverviewOptions): Record<string, string> {
  return o.without.length ? { without: o.without.join(',') } : {};
}

/** The place in the address: so the page can be reloaded and the browser buttons used. */
export function encodePlace(p: Place): string {
  const q = new URLSearchParams();
  if (p.view) q.set('view', p.view);
  if (p.path) q.set('doc', p.path);
  if (p.mode === 'document') q.set('mode', 'document');
  if (p.focus) q.set('focus', p.focus);
  if (p.line) q.set('line', String(p.line));
  if (p.diagram !== undefined) q.set('diagram', String(p.diagram));
  if (p.edit && p.diagram !== undefined) q.set('edit', '1');
  if (p.view === 'all' && p.overview) {
    for (const [k, v] of Object.entries(overviewParams(p.overview))) q.set(k, v);
  }
  return q.toString();
}

export function decodePlace(search: string): Place | undefined {
  const q = new URLSearchParams(search);
  const view = q.get('view') || undefined;
  const path = q.get('doc') || undefined;
  if (!view && !path) return undefined;
  const mode = q.get('mode') === 'document' || !view ? 'document' : 'graph';
  const place: Place = { mode };
  if (view) place.view = view;
  if (path) place.path = path;
  const focus = q.get('focus');
  if (focus) place.focus = focus;
  const line = Number(q.get('line'));
  if (Number.isInteger(line) && line > 0) place.line = line;
  const diagram = q.get('diagram');
  if (diagram !== null && /^\d+$/.test(diagram)) {
    place.diagram = Number(diagram);
    if (q.get('edit') === '1') place.edit = true;
  }
  if (view === 'all') {
    // The excluded types are format identifiers: one the format does not have excludes nothing.
    const without = (q.get('without') ?? '').split(',').filter(Boolean);
    place.overview = { without: [...new Set(without)] };
  }
  return place;
}

/**
 * The point of a document at the top of the view: the line a block starts at (`data-line`) and by how many pixels it
 * was passed. A point of the text, not a distance from the start, because diagrams are drawn later and change the
 * height of what precedes them.
 */
export interface Reading {
  line: number;
  offset: number;
}

/** How the place of an entry was being looked at: the frame of a graph view, the point of a document. */
export interface Kept {
  viewport?: Viewport;
  reading?: Reading;
}

interface HistoryState extends Kept {
  /** How many views come before this one in the session: if 0, there is no previous view. */
  depth: number;
  /** The place of the previous entry, encoded, if this entry was born from `go`. */
  from?: string;
}

/**
 * Navigation between views, on the browser history: one always goes back to the previous view (Requirement 4), as it
 * was left.
 */
@Injectable({ providedIn: 'root' })
export class Navigation {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly history = this.window.history;

  readonly place = signal<Place | undefined>(decodePlace(this.window.location.search));
  /** How the current place was being looked at, when going back to it. */
  private readonly kept = signal<Kept>(keptOf(this.state()));
  /** Saved frame of the current place, if it is a graph view. */
  readonly viewport = computed(() => this.kept().viewport);
  /** Saved reading point of the current place, if it is a document. */
  readonly reading = computed(() => this.kept().reading);
  readonly canGoBack = signal(this.state().depth > 0);

  /**
   * Whoever must finish before Back / Forward leave the place (the diagram editor saves the text it shows, ADR-004 D2).
   * If it answers `false` the history goes back to the entry left: the place does not change.
   */
  leaveGuard: (() => Promise<boolean>) | undefined;
  /**
   * How the shown place is being looked at (the graph view's frame, the document's point): leaving it, it is
   * remembered in its entry, so one comes back to it as it was left.
   */
  snapshot: (() => Kept) | undefined;
  /** The depth of the history entry of the shown place. */
  private shownDepth = this.state().depth;
  /** The next `popstate` is the return to the entry left, asked by `leaveGuard`. */
  private restoring = false;
  /**
   * How the entries left with Back / Forward were being looked at, by depth: an entry's state is written only while it
   * is the current entry, so it is written on arriving there. The history is a stack: a new entry at a depth replaces
   * those from there onwards.
   */
  private readonly left = new Map<number, Kept>();
  /** How to look at the entry `retreat` leads to. */
  private arriving: Kept | undefined;

  constructor() {
    const apply = (leaving: Kept) => {
      if (!empty(leaving)) this.left.set(this.shownDepth, leaving);
      const state = this.state();
      const kept = this.arriving ?? this.left.get(state.depth);
      this.arriving = undefined;
      this.left.delete(state.depth);
      if (kept) this.history.replaceState(withKept(state, kept), '');
      this.shownDepth = state.depth;
      this.kept.set(kept ?? keptOf(state));
      this.canGoBack.set(state.depth > 0);
      this.place.set(decodePlace(this.window.location.search));
    };
    const onPop = () => {
      if (this.restoring) {
        this.restoring = false;
        return;
      }
      // The place left is still the one shown: how it was being looked at is read now.
      const leaving = this.snapshot?.() ?? {};
      const guard = this.leaveGuard;
      if (!guard) return apply(leaving);
      const from = this.shownDepth;
      void guard().then((ok) => {
        const delta = from - this.state().depth;
        if (ok || delta === 0) return apply(leaving);
        this.arriving = undefined;
        this.restoring = true;
        this.history.go(delta);
      });
    };
    this.window.addEventListener('popstate', onPop);
    inject(DestroyRef).onDestroy(() => this.window.removeEventListener('popstate', onPop));
  }

  /**
   * Goes to another place, remembering how the one being left was looked at (`snapshot`; if it does not know, for
   * example while the place loads, what the entry already remembered stays). With `arriving` the new place starts from
   * there (e.g. selecting a node of the same view, which must not move).
   */
  go(place: Place, arriving: Kept = {}): void {
    const current = this.place();
    if (current && encodePlace(current) === encodePlace(place)) return;
    const state = this.state();
    const leaving = this.snapshot?.() ?? {};
    if (current && !empty(leaving)) this.history.replaceState(withKept(state, leaving), '');
    const depth = current ? state.depth + 1 : state.depth;
    for (const d of this.left.keys()) if (d >= depth) this.left.delete(d);
    const next: HistoryState = {
      ...arriving,
      depth,
      ...(current ? { from: encodePlace(current) } : {}),
    };
    this.history.pushState(next, '', this.url(place));
    this.shownDepth = depth;
    this.kept.set(arriving);
    this.canGoBack.set(depth > 0);
    this.place.set(place);
  }

  /**
   * Changes the current place without a new history entry (e.g. the overview options). With `kept` it also changes how
   * it is looked at, so the changed place does not take the view back to how it was before; an empty `kept` changes
   * nothing. With `null` it is forgotten: the new place is reached as if arriving there (e.g. closing the diagram
   * editor goes to the block just edited).
   */
  replace(place: Place, kept?: Kept | null): void {
    const state = this.state();
    const next = kept === null ? {} : kept && !empty(kept) ? kept : undefined;
    this.history.replaceState(next ? withKept(state, next) : state, '', this.url(place));
    if (next) this.kept.set(next);
    this.place.set(place);
  }

  /** The current entry was born from `go` starting from `place`: going back finds `place` again. */
  cameFrom(place: Place): boolean {
    return this.state().from === encodePlace(place);
  }

  /**
   * Goes back to the previous entry looking at it as `kept`, instead of leaving two equal entries one after the other
   * (e.g. removing the selection goes back to the entry without selection it started from, with the current frame).
   */
  retreat(kept: Kept): void {
    if (!this.canGoBack()) return;
    this.arriving = empty(kept) ? undefined : kept;
    this.history.back();
  }

  /** Forgets the current place, for example closing the project: the next project starts from its initial view. */
  clear(): void {
    this.history.replaceState(
      { depth: 0 } satisfies HistoryState,
      '',
      this.window.location.pathname,
    );
    this.shownDepth = 0;
    this.left.clear();
    this.kept.set({});
    this.canGoBack.set(false);
    this.place.set(undefined);
  }

  back(): void {
    if (this.canGoBack()) this.history.back();
  }

  private url(place: Place): string {
    const q = encodePlace(place);
    return `${this.window.location.pathname}${q ? `?${q}` : ''}`;
  }

  private state(): HistoryState {
    const s = this.history.state as Partial<HistoryState> | null;
    return {
      depth: typeof s?.depth === 'number' ? s.depth : 0,
      ...(s?.viewport ? { viewport: s.viewport } : {}),
      ...(s?.reading ? { reading: s.reading } : {}),
      ...(typeof s?.from === 'string' ? { from: s.from } : {}),
    };
  }
}

/** No way of looking at the place: it does not erase the one an entry remembers. */
const empty = (k: Kept) => !k.viewport && !k.reading;

const keptOf = (s: HistoryState): Kept => ({
  ...(s.viewport ? { viewport: s.viewport } : {}),
  ...(s.reading ? { reading: s.reading } : {}),
});

/** The state of an entry with another way of looking at it: the previous one does not stay. */
const withKept = ({ depth, from }: HistoryState, kept: Kept): HistoryState => ({
  ...kept,
  depth,
  ...(from !== undefined ? { from } : {}),
});
