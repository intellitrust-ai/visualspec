import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { ElementRole, ViewId } from '@visualspec/protocol';
import type { Viewport } from './graph/diagram';

/**
 * Le opzioni della vista d'insieme (Requisito 3; ADR-015 D4): i ruoli che esclude. Il client le propone con le viste
 * di raccolta dei formati attivi.
 */
export interface OverviewOptions {
  without: ElementRole[];
}

/** Dove si trova l'utente: una vista grafica, oppure un documento (Requisito 4). */
export interface Place {
  mode: 'graph' | 'document';
  /** La vista grafica; per un documento con una vista grafica, quella del selettore Grafo / Documento. */
  view?: ViewId;
  /** Il file aperto, se si conosce. */
  path?: string;
  /** Elemento da selezionare e centrare (Requisiti 4 e 10). */
  focus?: string;
  /** Riga del documento da mostrare, da 1, quando non c'è un elemento (es. arrivando da un avviso, Requisito 14). */
  line?: number;
  /** Solo per la vista d'insieme. */
  overview?: OverviewOptions;
  /** Un blocco di diagramma del documento, da 0: la vista documento lo mostra (ADR-004 D1). */
  diagram?: number;
  /** Il blocco `diagram` è aperto nell'editor dei diagrammi (ADR-004 D1). */
  edit?: boolean;
}

export const ALL_OVERVIEW: OverviewOptions = { without: [] };

const ROLES: readonly ElementRole[] = [
  'gruppo',
  'requisito',
  'registro',
  'decisione',
  'cambiamento',
];

/**
 * Le opzioni della vista d'insieme come parametri: i ruoli esclusi in `without`, separati da virgole, se ce ne sono. È
 * la stessa forma per l'indirizzo della pagina e per `/api/view` (vedi `ViewResponse` in protocol).
 */
export function overviewParams(o: OverviewOptions): Record<string, string> {
  return o.without.length ? { without: o.without.join(',') } : {};
}

/** Il luogo nell'indirizzo: così si può ricaricare la pagina e usare i pulsanti del browser. */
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
    const without = (q.get('without') ?? '').split(',');
    place.overview = { without: ROLES.filter((r) => without.includes(r)) };
  }
  return place;
}

interface HistoryState {
  /** Quante viste ci sono prima di questa nella sessione: se è 0, non c'è una vista precedente. */
  depth: number;
  viewport?: Viewport;
  /** Il luogo della voce precedente, codificato, se questa voce è nata da `go`. */
  from?: string;
}

/**
 * La navigazione tra le viste, sulla cronologia del browser: si torna sempre alla vista precedente (Requisito 4),
 * con la stessa inquadratura.
 */
@Injectable({ providedIn: 'root' })
export class Navigation {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly history = this.window.history;

  readonly place = signal<Place | undefined>(decodePlace(this.window.location.search));
  /** Inquadratura salvata del luogo attuale, quando ci si torna. */
  readonly viewport = signal<Viewport | undefined>(this.state().viewport);
  readonly canGoBack = signal(this.state().depth > 0);

  /**
   * Chi deve finire prima che Indietro / Avanti lascino il luogo (l'editor dei diagrammi salva il testo che mostra,
   * ADR-004 D2). Se risponde `false` si torna alla voce della cronologia lasciata: il luogo non cambia.
   */
  leaveGuard: (() => Promise<boolean>) | undefined;
  /**
   * L'inquadratura del luogo mostrato, se ce n'è una (la vista grafica): Indietro / Avanti la ricordano per la voce che
   * lasciano, così ci si torna come la si è lasciata.
   */
  snapshot: (() => Viewport | undefined) | undefined;
  /** La profondità della voce della cronologia del luogo mostrato. */
  private shownDepth = this.state().depth;
  /** Il prossimo `popstate` è il ritorno alla voce lasciata, chiesto da `leaveGuard`. */
  private restoring = false;
  /**
   * Le inquadrature delle voci lasciate con Indietro / Avanti, per profondità: lo stato di una voce si scrive solo
   * mentre è la voce attuale, perciò lo si scrive arrivandoci. La cronologia è una pila: una voce nuova a una
   * profondità sostituisce quelle da lì in avanti.
   */
  private readonly left = new Map<number, Viewport>();
  /** L'inquadratura con cui arrivare alla voce di `retreat`. */
  private arriving: Viewport | undefined;

  constructor() {
    const apply = (leaving: Viewport | undefined) => {
      if (leaving) this.left.set(this.shownDepth, leaving);
      const state = this.state();
      const viewport = this.arriving ?? this.left.get(state.depth) ?? state.viewport;
      this.arriving = undefined;
      this.left.delete(state.depth);
      if (viewport !== state.viewport) this.history.replaceState({ ...state, viewport }, '');
      this.shownDepth = state.depth;
      this.viewport.set(viewport);
      this.canGoBack.set(state.depth > 0);
      this.place.set(decodePlace(this.window.location.search));
    };
    const onPop = () => {
      if (this.restoring) {
        this.restoring = false;
        return;
      }
      // Il luogo lasciato è ancora quello mostrato: la sua inquadratura si legge adesso.
      const leaving = this.snapshot?.();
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
   * Va in un altro luogo, ricordando l'inquadratura di quello che si lascia. Con `arriving` il luogo nuovo parte da
   * quell'inquadratura (es. selezionando un nodo della stessa vista, che non deve muoversi).
   */
  go(place: Place, leaving?: Viewport, arriving?: Viewport): void {
    const current = this.place();
    if (current && encodePlace(current) === encodePlace(place)) return;
    const state = this.state();
    if (current) this.history.replaceState({ ...state, viewport: leaving }, '');
    const depth = current ? state.depth + 1 : state.depth;
    for (const d of this.left.keys()) if (d >= depth) this.left.delete(d);
    const next: HistoryState = {
      depth,
      ...(arriving ? { viewport: arriving } : {}),
      ...(current ? { from: encodePlace(current) } : {}),
    };
    this.history.pushState(next, '', this.url(place));
    this.shownDepth = depth;
    this.viewport.set(arriving);
    this.canGoBack.set(depth > 0);
    this.place.set(place);
  }

  /**
   * Cambia il luogo attuale senza una nuova voce nella cronologia (es. le opzioni della vista d'insieme). Con
   * `viewport` cambia anche l'inquadratura della voce, così il luogo cambiato non riporta la vista a quella di prima.
   */
  replace(place: Place, viewport?: Viewport): void {
    const state = this.state();
    this.history.replaceState(viewport ? { ...state, viewport } : state, '', this.url(place));
    if (viewport) this.viewport.set(viewport);
    this.place.set(place);
  }

  /** La voce attuale è nata da `go` partendo da `place`: tornando indietro si ritrova `place`. */
  cameFrom(place: Place): boolean {
    return this.state().from === encodePlace(place);
  }

  /**
   * Torna alla voce precedente portandoci l'inquadratura attuale, invece di lasciare due voci uguali una dopo l'altra
   * (es. togliendo la selezione, si torna alla voce senza selezione da cui si era partiti).
   */
  retreat(viewport?: Viewport): void {
    if (!this.canGoBack()) return;
    this.arriving = viewport;
    this.history.back();
  }

  /** Dimentica il luogo attuale, ad esempio chiudendo il progetto: il prossimo progetto parte dalla sua vista iniziale. */
  clear(): void {
    this.history.replaceState(
      { depth: 0 } satisfies HistoryState,
      '',
      this.window.location.pathname,
    );
    this.shownDepth = 0;
    this.left.clear();
    this.viewport.set(undefined);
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
      ...(typeof s?.from === 'string' ? { from: s.from } : {}),
    };
  }
}
