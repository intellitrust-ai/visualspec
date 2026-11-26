import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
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

/**
 * Il punto di un documento in cima alla vista: la riga da cui inizia un blocco (`data-line`) e di quanti pixel lo si è
 * superato. Un punto del testo, non una distanza dall'inizio, perché i diagrammi si disegnano dopo e cambiano
 * l'altezza di ciò che li precede.
 */
export interface Reading {
  line: number;
  offset: number;
}

/** Come si stava guardando il luogo di una voce: l'inquadratura di una vista grafica, il punto di un documento. */
export interface Kept {
  viewport?: Viewport;
  reading?: Reading;
}

interface HistoryState extends Kept {
  /** Quante viste ci sono prima di questa nella sessione: se è 0, non c'è una vista precedente. */
  depth: number;
  /** Il luogo della voce precedente, codificato, se questa voce è nata da `go`. */
  from?: string;
}

/**
 * La navigazione tra le viste, sulla cronologia del browser: si torna sempre alla vista precedente (Requisito 4),
 * come la si era lasciata.
 */
@Injectable({ providedIn: 'root' })
export class Navigation {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly history = this.window.history;

  readonly place = signal<Place | undefined>(decodePlace(this.window.location.search));
  /** Come si stava guardando il luogo attuale, quando ci si torna. */
  private readonly kept = signal<Kept>(keptOf(this.state()));
  /** Inquadratura salvata del luogo attuale, se è una vista grafica. */
  readonly viewport = computed(() => this.kept().viewport);
  /** Punto di lettura salvato del luogo attuale, se è un documento. */
  readonly reading = computed(() => this.kept().reading);
  readonly canGoBack = signal(this.state().depth > 0);

  /**
   * Chi deve finire prima che Indietro / Avanti lascino il luogo (l'editor dei diagrammi salva il testo che mostra,
   * ADR-004 D2). Se risponde `false` si torna alla voce della cronologia lasciata: il luogo non cambia.
   */
  leaveGuard: (() => Promise<boolean>) | undefined;
  /**
   * Come si sta guardando il luogo mostrato (l'inquadratura della vista grafica, il punto del documento): lasciandolo,
   * lo si ricorda nella sua voce, così ci si torna come lo si è lasciato.
   */
  snapshot: (() => Kept) | undefined;
  /** La profondità della voce della cronologia del luogo mostrato. */
  private shownDepth = this.state().depth;
  /** Il prossimo `popstate` è il ritorno alla voce lasciata, chiesto da `leaveGuard`. */
  private restoring = false;
  /**
   * Come si guardavano le voci lasciate con Indietro / Avanti, per profondità: lo stato di una voce si scrive solo
   * mentre è la voce attuale, perciò lo si scrive arrivandoci. La cronologia è una pila: una voce nuova a una
   * profondità sostituisce quelle da lì in avanti.
   */
  private readonly left = new Map<number, Kept>();
  /** Come guardare la voce a cui porta `retreat`. */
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
      // Il luogo lasciato è ancora quello mostrato: come lo si guardava si legge adesso.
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
   * Va in un altro luogo, ricordando come si guardava quello che si lascia (`snapshot`; se non lo sa, ad esempio
   * mentre il luogo carica, resta quanto la voce ricordava già). Con `arriving` il luogo nuovo parte da lì (es.
   * selezionando un nodo della stessa vista, che non deve muoversi).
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
   * Cambia il luogo attuale senza una nuova voce nella cronologia (es. le opzioni della vista d'insieme). Con `kept`
   * cambia anche come lo si guarda, così il luogo cambiato non riporta la vista a com'era prima; un `kept` vuoto non
   * cambia niente. Con `null` lo si dimentica: il luogo nuovo si raggiunge come se ci si arrivasse (es. chiudendo
   * l'editor dei diagrammi si va al blocco appena modificato).
   */
  replace(place: Place, kept?: Kept | null): void {
    const state = this.state();
    const next = kept === null ? {} : kept && !empty(kept) ? kept : undefined;
    this.history.replaceState(next ? withKept(state, next) : state, '', this.url(place));
    if (next) this.kept.set(next);
    this.place.set(place);
  }

  /** La voce attuale è nata da `go` partendo da `place`: tornando indietro si ritrova `place`. */
  cameFrom(place: Place): boolean {
    return this.state().from === encodePlace(place);
  }

  /**
   * Torna alla voce precedente guardandola come `kept`, invece di lasciare due voci uguali una dopo l'altra (es.
   * togliendo la selezione, si torna alla voce senza selezione da cui si era partiti, con l'inquadratura attuale).
   */
  retreat(kept: Kept): void {
    if (!this.canGoBack()) return;
    this.arriving = empty(kept) ? undefined : kept;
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

/** Nessun modo di guardare il luogo: non cancella quello che una voce ricorda. */
const empty = (k: Kept) => !k.viewport && !k.reading;

const keptOf = (s: HistoryState): Kept => ({
  ...(s.viewport ? { viewport: s.viewport } : {}),
  ...(s.reading ? { reading: s.reading } : {}),
});

/** Lo stato di una voce con un altro modo di guardarla: quello di prima non resta. */
const withKept = ({ depth, from }: HistoryState, kept: Kept): HistoryState => ({
  ...kept,
  depth,
  ...(from !== undefined ? { from } : {}),
});
