import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type {
  DiagramConflict,
  DiagramSource,
  DiagramWrite,
  ErrorResponse,
} from '@visualspec/protocol';
import { HlmAlert } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { firstValueFrom } from 'rxjs';
import { I18n } from '../i18n';
import { Live, onNotice } from '../live/live';
import { Navigation } from '../navigation';

/** Perché le modifiche non si salvano: un conflitto con il server, o il diagramma cambiato sul disco (Requisito 13). */
export type EditorConflict = DiagramConflict | 'diagramma-esterno';

/** Attesa massima della risposta di archyne a `getCode`, prima di lasciare l'editor. */
const CODE_TIMEOUT = 1000;
/**
 * Dopo `loaded`, per quanto tempo un `change` con un testo diverso da quello caricato non è dell'utente: archyne, appena
 * aperto, manda in ritardo (circa 700 ms dall'avvio) il suo diagramma di esempio e torna a mostrarlo, anche se nel
 * frattempo ha caricato il nostro. Succede quando archyne è già nella cache del browser e il `load` arriva presto.
 * Provvisorio: il difetto è corretto nel fork di archyne; con quella versione questa protezione (`SETTLE`, `accepts`,
 * `data-settled`) si toglie (ADR-004 D6).
 */
const SETTLE = 1500;
/** Quante volte, nell'attesa, si rimanda il testo ad archyne prima di arrendersi (e di non salvare nulla). */
const MAX_RELOADS = 3;

/**
 * L'editor dei diagrammi (ADR-004 D1 e D2): archyne in un iframe, nel suo modo incorporato, su un file `.mermaid` o
 * su un blocco di un documento. È l'unico componente che conosce archyne (ADR-004 D4): gli manda il testo con `load`,
 * riceve le modifiche con `change` e le scrive sul server, una richiesta alla volta, con il testo di partenza (D3).
 * I messaggi dell'iframe non aggiornano l'interfaccia uno per uno: cambia solo lo stato del salvataggio (ADR-005 D3).
 */
@Component({
  selector: 'app-diagram-editor',
  imports: [HlmAlert, HlmButton],
  // Per i test end-to-end: archyne ha caricato il diagramma ed è passata l'attesa (`SETTLE`).
  host: { '[attr.data-settled]': 'settled()' },
  template: `
    <div class="bar">
      <code class="path"
        >{{ path() }}{{ block() !== undefined ? ' · #' + (block()! + 1) : '' }}</code
      >
      <span class="state" data-testid="diagram-state" aria-live="polite">{{ stateText() }}</span>
      <span class="spacer"></span>
      @if (block() !== undefined) {
        <button hlmBtn variant="outline" size="sm" (click)="close()">
          {{ t().diagramEditor.close }}
        </button>
      }
    </div>
    @if (conflict(); as c) {
      <div
        hlmAlert
        variant="destructive"
        class="conflict"
        role="alert"
        data-testid="diagram-conflict"
      >
        <span>{{ t().diagramEditor.conflicts[c] }}</span>
        <span class="actions">
          @if (c !== 'diagramma-mancante') {
            <button hlmBtn variant="outline" size="sm" (click)="useDisk()">
              {{ t().diagramEditor.useDisk }}
            </button>
          }
          @if (c !== 'diagramma-mancante' && c !== 'diagramma-non-valido') {
            <button hlmBtn size="sm" (click)="keepMine()">{{ t().diagramEditor.keepMine }}</button>
          }
        </span>
      </div>
    } @else if (error(); as e) {
      <div hlmAlert variant="destructive" class="conflict" role="alert">
        <span>{{
          e.read
            ? t().diagramEditor.readFailed(reasonText(e.reason))
            : t().diagramEditor.saveFailed(reasonText(e.reason))
        }}</span>
        <button hlmBtn variant="outline" size="sm" (click)="retry()">
          {{ t().diagramEditor.retry }}
        </button>
      </div>
    }
    @if (unsavedLeave()) {
      <div hlmAlert class="conflict" role="alert" data-testid="diagram-unsaved">
        <span>{{ t().diagramEditor.unsavedLeave }}</span>
      </div>
    }
    <iframe #frame class="frame" [src]="src" [title]="t().diagramEditor.title"></iframe>
  `,
  styles: `
    /* In colonna: l'avviso di conflitto c'è solo a volte, e l'editor prende sempre tutto lo spazio che resta. */
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.25rem 0.75rem;
      border-bottom: 1px solid var(--border);
      min-height: 2.5rem;
    }
    .path {
      font-size: 0.8rem;
    }
    .state {
      font-size: 0.75rem;
      color: var(--muted-foreground);
    }
    .spacer {
      flex: 1;
    }
    .conflict {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin: 0.5rem 0.75rem;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
    }
    .frame {
      flex: 1;
      min-height: 0;
      width: 100%;
      border: 0;
    }
  `,
})
export class DiagramEditor {
  /** Il file, relativo alla cartella del progetto: un `.mermaid`, oppure il documento del blocco. */
  readonly path = input.required<string>();
  /** Il blocco di diagramma del documento, da 0; assente per un file di diagramma. */
  readonly block = input<number | undefined>(undefined);
  /** L'utente chiude l'editor di un blocco: si torna alla vista documento. */
  readonly closed = output<void>();

  protected readonly t = inject(I18n).t;
  private readonly http = inject(HttpClient);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  private readonly window =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.ownerDocument.defaultView!;
  /** archyne, sulla stessa origine; manda i diagrammi solo a questa pagina (`origin`). */
  protected readonly src = inject(DomSanitizer).bypassSecurityTrustResourceUrl(
    `/archyne/?embed=1&origin=${encodeURIComponent(this.window.location.origin)}`,
  );

  protected readonly state = signal<'loading' | 'idle' | 'saving' | 'saved'>('loading');
  protected readonly conflict = signal<EditorConflict | null>(null);
  /** Una richiesta non riuscita per un motivo che non è un conflitto: la lettura del diagramma o la scrittura. */
  protected readonly error = signal<{ reason: string; read: boolean } | null>(null);
  /** Si è chiesto di uscire con modifiche non salvate: una seconda richiesta, senza modifiche nuove, le abbandona. */
  protected readonly unsavedLeave = signal(false);
  private warnedText: string | undefined;
  /** Il diagramma è cambiato altrove, ma non si è potuto rileggerlo: `retry` lo rilegge. */
  private stale = false;
  protected readonly stateText = computed(() => {
    const t = this.t().diagramEditor;
    return { loading: t.loading, idle: '', saving: t.saving, saved: t.saved }[this.state()];
  });

  /** Il testo del diagramma sul disco, come il server l'ha dato o scritto: il testo di partenza della scrittura. */
  private base: string | undefined;
  /** L'ultimo testo ricevuto da archyne e non ancora inviato. */
  private latest: string | undefined;
  /** La scrittura in corso. */
  private writing: Promise<void> | undefined;
  private ready = false;
  /** Il testo mandato ad archyne con `load`, finché non risponde `loaded`. */
  private loading: string | undefined;
  /** Il testo che archyne mostra per nostro `load`; `undefined` finché non l'ha caricato. */
  private shown: string | undefined;
  private settleUntil = 0;
  private reloads = 0;
  private settleTimer: number | undefined;
  protected readonly settled = signal(false);
  /** Chi aspetta la risposta di archyne a `getCode`. */
  private codeWaiters: ((code: string | undefined) => void)[] = [];

  constructor() {
    // Un altro diagramma: si legge e si manda ad archyne.
    effect(() => {
      const path = this.path();
      const block = this.block();
      untracked(() => void this.open(path, block));
    });
    const onMessage = (e: MessageEvent) => this.message(e);
    this.window.addEventListener('message', onMessage);
    inject(DestroyRef).onDestroy(() => {
      this.window.removeEventListener('message', onMessage);
      this.window.clearTimeout(this.settleTimer);
    });

    // Il diagramma è cambiato altrove (Requisito 13): un file con la notifica `diagramma`, un blocco con il suo documento.
    const live = inject(Live);
    // Dopo una riconnessione (`paths: null`) può essere cambiato qualunque diagramma.
    onNotice(live.diagram, (c) => {
      if (this.block() === undefined && c.path === this.path()) void this.external();
    });
    onNotice(live.documents, (c) => {
      if (c.paths === null || (this.block() !== undefined && c.paths.includes(this.path())))
        void this.external();
    });

    // Indietro / Avanti del browser passano dalla stessa uscita degli altri comandi.
    const nav = inject(Navigation);
    const guard = () => this.leave();
    nav.leaveGuard = guard;
    // Chiudendo la scheda con modifiche non salvate, il browser chiede conferma.
    const onUnload = (e: BeforeUnloadEvent) => {
      if (this.unsaved()) e.preventDefault();
    };
    this.window.addEventListener('beforeunload', onUnload);
    inject(DestroyRef).onDestroy(() => {
      if (nav.leaveGuard === guard) nav.leaveGuard = undefined;
      this.window.removeEventListener('beforeunload', onUnload);
    });
  }

  /**
   * Prima di lasciare l'editor (ADR-004 D2): si chiede ad archyne il testo corrente, che può contenere modifiche non
   * ancora mandate, e lo si scrive; dopo un errore si riprova una volta. Restituisce `false` se restano modifiche non
   * salvate (un conflitto, il server non raggiungibile): l'editor lo dice e si resta. Una seconda richiesta di uscire,
   * senza modifiche nuove nel frattempo, le abbandona e restituisce `true`.
   */
  async leave(): Promise<boolean> {
    const code = await this.currentCode();
    if (code !== undefined && code !== this.base) this.latest = code;
    if (this.error() && !this.error()!.read) this.error.set(null);
    this.pump();
    while (this.writing) await this.writing;
    if (!this.unsaved()) return true;
    if (this.unsavedLeave() && this.warnedText === this.latest) return true;
    this.warnedText = this.latest;
    this.unsavedLeave.set(true);
    return false;
  }

  /** C'è un testo dell'editor non ancora scritto sul disco. */
  private unsaved(): boolean {
    return this.latest !== undefined && this.latest !== this.base;
  }

  protected close(): void {
    void this.leave().then((ok) => ok && this.closed.emit());
  }

  /** Usa la versione sul disco: le modifiche non salvate si perdono. */
  protected async useDisk(): Promise<void> {
    this.latest = undefined;
    this.conflict.set(null);
    await this.open(this.path(), this.block());
  }

  /** Tiene la versione dell'editor: la si scrive sopra quella sul disco. */
  protected async keepMine(): Promise<void> {
    const mine = (await this.currentCode()) ?? this.latest;
    const disk = await this.read(this.path(), this.block());
    if (typeof disk === 'string') return this.conflict.set(disk);
    if ('error' in disk) {
      // Senza la versione sul disco non si sceglie: si riprova la scrittura, che riporta il conflitto se c'è ancora.
      this.conflict.set(null);
      return this.error.set({ reason: disk.error, read: true });
    }
    this.base = disk.text;
    this.latest = mine;
    this.conflict.set(null);
    this.pump();
  }

  /** Il motivo di una scrittura non riuscita, nella lingua dell'interfaccia. */
  protected reasonText(reason: string): string {
    const t = this.t();
    if (reason === 'offline' || reason === 'server') return t.graph.saveReasons[reason];
    return t.warnings.reasons[reason] ?? reason;
  }

  /** Riprova ciò che non è riuscito: la lettura del diagramma, la rilettura dopo un cambiamento, o la scrittura. */
  protected retry(): void {
    this.error.set(null);
    if (this.base === undefined) void this.open(this.path(), this.block());
    else if (this.stale) void this.external();
    else this.pump();
  }

  private async open(path: string, block: number | undefined): Promise<void> {
    this.state.set('loading');
    this.base = undefined;
    this.latest = undefined;
    this.conflict.set(null);
    this.error.set(null);
    this.unsavedLeave.set(false);
    this.stale = false;
    this.reloads = 0;
    // Fino al `loaded` del testo nuovo, ciò che archyne manda è del diagramma di prima.
    this.shown = undefined;
    this.loading = undefined;
    const source = await this.read(path, block);
    if (path !== this.path() || block !== this.block()) return;
    if (typeof source === 'string') return this.conflict.set(source);
    if ('error' in source) return this.error.set({ reason: source.error, read: true });
    this.base = source.text;
    this.state.set('idle');
    if (this.ready) this.load(source.text);
  }

  /** Il diagramma è cambiato sul disco: senza modifiche in sospeso lo si ricarica, altrimenti si chiede all'utente. */
  private async external(): Promise<void> {
    const source = await this.read(this.path(), this.block());
    if (typeof source === 'string') return this.conflict.set(source);
    if ('error' in source) {
      // Una lettura non riuscita non dice che il diagramma manca: si riprova, e intanto non si scrive.
      this.stale = true;
      return this.error.set({ reason: source.error, read: true });
    }
    this.stale = false;
    if (source.text === this.base) return;
    if (this.latest === undefined && !this.writing && !this.conflict()) {
      this.base = source.text;
      if (this.ready) this.load(source.text);
      return;
    }
    this.conflict.set('diagramma-esterno');
  }

  private message(e: MessageEvent): void {
    const frame = this.frame().nativeElement;
    if (e.source !== frame.contentWindow || e.origin !== this.window.location.origin) return;
    const data = e.data as { type?: string; code?: unknown } | null;
    switch (data?.type) {
      case 'ready':
        this.ready = true;
        if (this.base !== undefined) this.load(this.base);
        break;
      case 'loaded':
        // Solo il `loaded` del nostro `load`: da qui le modifiche sono dell'utente, dopo l'attesa.
        if (this.loading === undefined) return;
        this.shown = this.loading;
        this.loading = undefined;
        this.settleUntil = performance.now() + SETTLE;
        this.window.clearTimeout(this.settleTimer);
        this.settleTimer = this.window.setTimeout(() => this.settled.set(true), SETTLE);
        break;
      case 'change':
        if (typeof data.code !== 'string' || !this.accepts(data.code)) return;
        this.latest = data.code;
        this.unsavedLeave.set(false);
        this.pump();
        break;
      case 'code': {
        const waiters = this.codeWaiters;
        this.codeWaiters = [];
        for (const w of waiters) w(typeof data.code === 'string' ? data.code : undefined);
        break;
      }
    }
  }

  /** Manda un testo ad archyne; i suoi `change` contano solo dopo il `loaded` di questo testo (`accepts`). */
  private load(code: string): void {
    this.loading = code;
    this.shown = undefined;
    this.settled.set(false);
    this.window.clearTimeout(this.settleTimer);
    this.post({ type: 'load', code });
  }

  /**
   * Un testo mandato da archyne è una modifica dell'utente da salvare? No prima che archyne abbia caricato il nostro
   * testo (è il suo diagramma iniziale), né subito dopo se è diverso da quello caricato: archyne è tornato al suo
   * diagramma di esempio, e gli si rimanda il nostro.
   */
  private accepts(code: string): boolean {
    if (this.shown === undefined) return false;
    if (performance.now() >= this.settleUntil || code === this.shown) return true;
    if (this.reloads < MAX_RELOADS) {
      this.reloads++;
      this.load(this.shown);
    }
    return false;
  }

  /** Manda l'ultimo testo, se ce n'è uno nuovo e nessuna scrittura è in corso o bloccata da un conflitto. */
  private pump(): void {
    if (this.writing || this.base === undefined || this.conflict() || this.error()) return;
    const text = this.latest;
    if (text === undefined) return;
    this.latest = undefined;
    if (text === this.base) return;
    this.state.set('saving');
    const change: DiagramWrite = {
      path: this.path(),
      base: this.base,
      text,
      ...(this.block() !== undefined ? { block: this.block()! } : {}),
    };
    this.writing = firstValueFrom(this.http.put<DiagramSource>('/api/diagram', change)).then(
      (written) => {
        this.writing = undefined;
        if (written.path !== this.path() || written.block !== this.block()) return;
        this.base = written.text;
        if (this.latest !== undefined) this.pump();
        else {
          this.state.set('saved');
          this.unsavedLeave.set(false);
        }
      },
      (e: unknown) => {
        this.writing = undefined;
        // Il testo non scritto resta da scrivere, dopo la scelta dell'utente.
        this.latest ??= text;
        this.state.set('idle');
        const reason = errorOf(e);
        if (CONFLICTS.has(reason)) this.conflict.set(reason as DiagramConflict);
        else this.error.set({ reason, read: false });
      },
    );
  }

  /**
   * Il diagramma sul server. Manca (`diagramma-mancante`) solo se il server lo dice (404) o il file non c'è più
   * (`ENOENT`); ogni altro errore (server non raggiungibile, codifica non valida) è un `error` da riprovare.
   */
  private async read(
    path: string,
    block: number | undefined,
  ): Promise<DiagramSource | DiagramConflict | { error: string }> {
    const params: Record<string, string> =
      block === undefined ? { path } : { path, block: String(block) };
    try {
      return await firstValueFrom(this.http.get<DiagramSource>('/api/diagram', { params }));
    } catch (e) {
      const reason = errorOf(e);
      if (CONFLICTS.has(reason)) return reason as DiagramConflict;
      if (reason === 'ENOENT' || (e instanceof HttpErrorResponse && e.status === 404))
        return 'diagramma-mancante';
      return { error: reason };
    }
  }

  /** Il testo che archyne mostra ora, o niente se non risponde. */
  private currentCode(): Promise<string | undefined> {
    // Prima del `loaded` del nostro testo archyne mostra il suo diagramma iniziale, non il nostro.
    if (!this.ready || this.shown === undefined) return Promise.resolve(undefined);
    return new Promise((ok) => {
      const timer = this.window.setTimeout(() => ok(undefined), CODE_TIMEOUT);
      this.codeWaiters.push((code) => {
        this.window.clearTimeout(timer);
        ok(code);
      });
      this.post({ type: 'getCode' });
    });
  }

  private post(message: { type: 'load'; code: string } | { type: 'getCode' }): void {
    this.frame().nativeElement.contentWindow?.postMessage(message, this.window.location.origin);
  }
}

const CONFLICTS = new Set<string>([
  'diagramma-cambiato',
  'diagramma-mancante',
  'diagramma-non-valido',
]);

/** Il motivo di un errore del server: un conflitto, un codice del sistema, o lo stato HTTP. */
function errorOf(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return 'server';
  const error = (e.error as Partial<ErrorResponse> | null)?.error;
  if (typeof error === 'string' && (CONFLICTS.has(error) || /^E[A-Z]+$/.test(error))) return error;
  return e.status === 0 ? 'offline' : 'server';
}
