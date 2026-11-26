import { DOCUMENT } from '@angular/common';
import type { HttpInterceptorFn } from '@angular/common/http';
import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import type { EventsPath, ServerEvent, TabHeader, ViewId } from '@visualspec/protocol';

const EVENTS_PATH: EventsPath = '/api/events';
const TAB_HEADER: TabHeader = 'x-visualspec-tab';
/** Attese prima di riprovare a collegarsi: crescono fino al massimo e tornano al minimo quando la connessione riesce. */
const RETRY_MIN = 500;
const RETRY_MAX = 10_000;

/** Un cambiamento notificato; `revision` distingue due notifiche uguali. */
export interface DocumentsChange {
  revision: number;
  /** I documenti cambiati; `null` se può essere cambiato tutto (una riconnessione dopo notifiche perse). */
  paths: string[] | null;
}
export interface LayoutChange {
  revision: number;
  /** Le viste cambiate; `null` se può essere cambiata ogni vista. */
  views: ViewId[] | null;
}

/**
 * Le notifiche del server (ADR-008 D3): un WebSocket per scheda, riaperto quando cade. Espone come signals i cambiamenti
 * causati da altri (altre schede, editor, git); quelli causati da questa scheda si ignorano, perché li conosce già.
 * Dopo una riconnessione, se la revisione del server non è quella nota, si notifica che può essere cambiato tutto
 * (`paths: null`): qualcosa è sfuggito. Non si notifica un'apertura: se il progetto è cambiato lo dice il guscio, che
 * rilegge il progetto; altrimenti l'utente resta dov'era.
 */
@Injectable({ providedIn: 'root' })
export class Live {
  private readonly window = inject(DOCUMENT).defaultView;
  /** L'identificativo di questa scheda, nelle richieste che modificano qualcosa (`liveInterceptor`). */
  readonly tab = newTab(this.window);

  /** Sono cambiati documenti del progetto. */
  readonly documents = signal<DocumentsChange | null>(null);
  /** È cambiato il layout di alcune viste. */
  readonly layout = signal<LayoutChange | null>(null);
  /** È cambiato un file di diagramma (in un'altra scheda, o da fuori). */
  readonly diagram = signal<{ revision: number; path: string } | null>(null);
  /** È stato aperto o chiuso un progetto (in un'altra scheda); il valore cresce a ogni notifica. */
  readonly opening = signal(0);

  private revision: number | undefined;
  private retry = RETRY_MIN;
  private started = false;

  /** Apre la connessione; si chiama una volta, all'avvio dell'applicazione (`main.ts`). */
  start(): void {
    if (this.started || !this.window || typeof this.window.WebSocket === 'undefined') return;
    this.started = true;
    this.connect();
  }

  private connect(): void {
    const w = this.window!;
    const scheme = w.location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new w.WebSocket(`${scheme}://${w.location.host}${EVENTS_PATH}`);
    socket.onmessage = (m: MessageEvent) => {
      try {
        this.receive(JSON.parse(String(m.data)) as ServerEvent);
      } catch {
        // Un messaggio che non si interpreta non cambia nulla.
      }
    };
    socket.onclose = () => {
      w.setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(this.retry * 2, RETRY_MAX);
    };
  }

  private receive(event: ServerEvent): void {
    const known = this.revision;
    this.revision = event.revision;
    if (event.type === 'benvenuto') {
      this.retry = RETRY_MIN;
      // Dopo una riconnessione: se il server è andato avanti (o è ripartito), si rilegge ciò che si mostra.
      if (known !== undefined && known !== event.revision) {
        this.documents.set({ revision: event.revision, paths: null });
        this.layout.set({ revision: event.revision, views: null });
      }
      return;
    }
    if (event.source === this.tab) return;
    if (event.type === 'apertura') this.opening.update((n) => n + 1);
    else if (event.type === 'progetto')
      this.documents.set({ revision: event.revision, paths: event.paths });
    else if (event.type === 'diagramma')
      this.diagram.set({ revision: event.revision, path: event.path });
    else this.layout.set({ revision: event.revision, views: event.views });
  }
}

/**
 * Esegue `run` a ogni notifica nuova di `source` (es. `Live.documents`), non alla prima lettura: un componente creato
 * dopo una notifica non rifà le richieste appena fatte. Va chiamata in un contesto di iniezione.
 */
export function onNotice<T>(source: () => T | null, run: (value: T) => void): void {
  let seen = untracked(source);
  effect(() => {
    const value = source();
    if (value === seen || value === null) return;
    seen = value;
    untracked(() => run(value));
  });
}

/** Una risorsa da rileggere dopo una notifica (`httpResource`). */
export interface Reloadable {
  isLoading: Signal<boolean>;
  reload(): boolean;
}

/**
 * Rilegge una risorsa dopo una notifica. Se una sua richiesta è in corso, `reload()` non fa niente e la risposta in
 * arrivo può essere di prima del cambiamento (es. un 404 per una vista appena creata): la si rilegge appena arriva.
 * `stale` è vero finché la risposta della risorsa può essere di prima: chi la giudica (es. "la vista non esiste più")
 * aspetta. Resta vero finché la richiesta nuova non ha risposto, perché subito dopo `reload()` la risorsa mostra
 * ancora la risposta vecchia. Va chiamata in un contesto di iniezione.
 */
export function reloader(resource: Reloadable): { reload(): void; stale: Signal<boolean> } {
  /** `waiting`: la richiesta in corso è di prima; `again`: riletta, non ancora partita; `loading`: partita. */
  const phase = signal<'none' | 'waiting' | 'again' | 'loading'>('none');
  effect(() => {
    const p = phase();
    const loading = resource.isLoading();
    untracked(() => {
      if (p === 'waiting' && !loading) phase.set(resource.reload() ? 'again' : 'none');
      else if (p === 'again' && loading) phase.set('loading');
      else if (p === 'loading' && !loading) phase.set('none');
    });
  });
  return {
    reload: () => {
      if (!resource.reload() && untracked(resource.isLoading)) phase.set('waiting');
    },
    stale: computed(() => phase() !== 'none'),
  };
}

/** Aggiunge l'identificativo della scheda alle richieste delle API che modificano qualcosa (ADR-008 D3). */
export const liveInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method === 'GET' || !req.url.startsWith('/api/')) return next(req);
  return next(req.clone({ setHeaders: { [TAB_HEADER]: inject(Live).tab } }));
};

function newTab(w: Window | null): string {
  const c = w?.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
