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

/** Why the changes are not saved: a conflict with the server, or the diagram changed on disk (Requirement 13). */
export type EditorConflict = DiagramConflict | 'diagram-external';

/** Maximum wait for archyne's answer to `getCode`, before leaving the editor. */
const CODE_TIMEOUT = 1000;

/**
 * The diagram editor (ADR-004 D1 and D2): archyne in an iframe, in its embedded mode, on a `.mermaid` file or on a
 * block of a document. It is the only component that knows archyne (ADR-004 D4): it sends it the text with `load`,
 * receives the changes with `change` and writes them to the server, one request at a time, with the base text (D3).
 * The iframe's messages do not update the interface one by one: only the save state changes (ADR-005 D3).
 */
@Component({
  selector: 'app-diagram-editor',
  imports: [HlmAlert, HlmButton],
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
          @if (c !== 'diagram-missing') {
            <button hlmBtn variant="outline" size="sm" (click)="useDisk()">
              {{ t().diagramEditor.useDisk }}
            </button>
          }
          @if (c !== 'diagram-missing' && c !== 'diagram-invalid') {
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
    /* In a column: the conflict notice is there only sometimes, and the editor always takes all the remaining space. */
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
  /** The file, relative to the project folder: a `.mermaid`, or the block's document. */
  readonly path = input.required<string>();
  /** The document's diagram block, from 0; absent for a diagram file. */
  readonly block = input<number | undefined>(undefined);
  /** The user closes a block's editor: back to the document view. */
  readonly closed = output<void>();

  protected readonly t = inject(I18n).t;
  private readonly http = inject(HttpClient);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  private readonly window =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.ownerDocument.defaultView!;
  /**
   * archyne, on the same origin; it sends diagrams only to this page (`origin`). With `pan=drag` dragging on the
   * background moves the view, as in the graph views; the selection rectangle is Shift + drag.
   */
  protected readonly src = inject(DomSanitizer).bypassSecurityTrustResourceUrl(
    `/archyne/?embed=1&origin=${encodeURIComponent(this.window.location.origin)}&pan=drag`,
  );

  protected readonly state = signal<'loading' | 'idle' | 'saving' | 'saved'>('loading');
  protected readonly conflict = signal<EditorConflict | null>(null);
  /** A request that failed for a reason other than a conflict: reading the diagram or writing it. */
  protected readonly error = signal<{ reason: string; read: boolean } | null>(null);
  /** Leaving was asked with unsaved changes: a second request, without new changes, abandons them. */
  protected readonly unsavedLeave = signal(false);
  private warnedText: string | undefined;
  /** The diagram changed elsewhere, but could not be reread: `retry` rereads it. */
  private stale = false;
  protected readonly stateText = computed(() => {
    const t = this.t().diagramEditor;
    return { loading: t.loading, idle: '', saving: t.saving, saved: t.saved }[this.state()];
  });

  /** The diagram text on disk, as the server gave or wrote it: the base text of the write. */
  private base: string | undefined;
  /** The last text received from archyne and not yet sent. */
  private latest: string | undefined;
  /** The write in progress. */
  private writing: Promise<void> | undefined;
  private ready = false;
  /** Whoever waits for archyne's answer to `getCode`. */
  private codeWaiters: ((code: string | undefined) => void)[] = [];

  constructor() {
    // Another diagram: it is read and sent to archyne.
    effect(() => {
      const path = this.path();
      const block = this.block();
      untracked(() => void this.open(path, block));
    });
    const onMessage = (e: MessageEvent) => this.message(e);
    this.window.addEventListener('message', onMessage);
    inject(DestroyRef).onDestroy(() => this.window.removeEventListener('message', onMessage));

    // The diagram changed elsewhere (Requirement 13): a file with the `diagram` notice, a block with its document.
    const live = inject(Live);
    // After a reconnection (`paths: null`) any diagram may have changed.
    onNotice(live.diagram, (c) => {
      if (this.block() === undefined && c.path === this.path()) void this.external();
    });
    onNotice(live.documents, (c) => {
      if (c.paths === null || (this.block() !== undefined && c.paths.includes(this.path())))
        void this.external();
    });

    // The browser's Back / Forward go through the same exit as the other commands.
    const nav = inject(Navigation);
    const guard = () => this.leave();
    nav.leaveGuard = guard;
    // Closing the tab with unsaved changes, the browser asks for confirmation.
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
   * Before leaving the editor (ADR-004 D2): archyne is asked for the current text, which may hold changes not yet
   * sent, and it is written; after an error it is retried once. Returns `false` if unsaved changes remain (a conflict,
   * the server unreachable): the editor says so and stays. A second request to leave, without new changes in the
   * meantime, abandons them and returns `true`.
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

  /** There is an editor text not yet written to disk. */
  private unsaved(): boolean {
    return this.latest !== undefined && this.latest !== this.base;
  }

  protected close(): void {
    void this.leave().then((ok) => ok && this.closed.emit());
  }

  /** Uses the version on disk: the unsaved changes are lost. */
  protected async useDisk(): Promise<void> {
    this.latest = undefined;
    this.conflict.set(null);
    await this.open(this.path(), this.block());
  }

  /** Keeps the editor's version: it is written over the one on disk. */
  protected async keepMine(): Promise<void> {
    const mine = (await this.currentCode()) ?? this.latest;
    const disk = await this.read(this.path(), this.block());
    if (typeof disk === 'string') return this.conflict.set(disk);
    if ('error' in disk) {
      // Without the version on disk there is no choice: the write is retried, which reports the conflict if it is still there.
      this.conflict.set(null);
      return this.error.set({ reason: disk.error, read: true });
    }
    this.base = disk.text;
    this.latest = mine;
    this.conflict.set(null);
    this.pump();
  }

  /** The reason a write failed, in the interface language. */
  protected reasonText(reason: string): string {
    const t = this.t();
    if (reason === 'offline' || reason === 'server') return t.graph.saveReasons[reason];
    return t.warnings.reasons[reason] ?? reason;
  }

  /** Retries what failed: reading the diagram, rereading after a change, or the write. */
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
    const source = await this.read(path, block);
    if (path !== this.path() || block !== this.block()) return;
    if (typeof source === 'string') return this.conflict.set(source);
    if ('error' in source) return this.error.set({ reason: source.error, read: true });
    this.base = source.text;
    this.state.set('idle');
    if (this.ready) this.post({ type: 'load', code: source.text });
  }

  /** The diagram changed on disk: without pending changes it is reloaded, otherwise the user is asked. */
  private async external(): Promise<void> {
    const source = await this.read(this.path(), this.block());
    if (typeof source === 'string') return this.conflict.set(source);
    if ('error' in source) {
      // A failed read does not say the diagram is missing: it is retried, and meanwhile nothing is written.
      this.stale = true;
      return this.error.set({ reason: source.error, read: true });
    }
    this.stale = false;
    if (source.text === this.base) return;
    if (this.latest === undefined && !this.writing && !this.conflict()) {
      this.base = source.text;
      if (this.ready) this.post({ type: 'load', code: source.text });
      return;
    }
    this.conflict.set('diagram-external');
  }

  private message(e: MessageEvent): void {
    const frame = this.frame().nativeElement;
    if (e.source !== frame.contentWindow || e.origin !== this.window.location.origin) return;
    const data = e.data as { type?: string; code?: unknown } | null;
    switch (data?.type) {
      case 'ready':
        this.ready = true;
        if (this.base !== undefined) this.post({ type: 'load', code: this.base });
        break;
      case 'change':
        // archyne sends `change` only for the user's changes after the first `load` (ADR-004 D2).
        if (typeof data.code !== 'string') return;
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

  /** Sends the last text, if there is a new one and no write is in progress or blocked by a conflict. */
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
        // The unwritten text stays to be written, after the user's choice.
        this.latest ??= text;
        this.state.set('idle');
        const reason = errorOf(e);
        if (CONFLICTS.has(reason)) this.conflict.set(reason as DiagramConflict);
        else this.error.set({ reason, read: false });
      },
    );
  }

  /**
   * The diagram on the server. It is missing (`diagram-missing`) only if the server says so (404) or the file is gone
   * (`ENOENT`); every other error (server unreachable, invalid encoding) is an `error` to retry.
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
        return 'diagram-missing';
      return { error: reason };
    }
  }

  /** The text archyne shows now, or nothing if it does not answer. */
  private currentCode(): Promise<string | undefined> {
    // Before the first `load` archyne answers without `code` (ADR-004 D6): nothing to save.
    if (!this.ready) return Promise.resolve(undefined);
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

const CONFLICTS = new Set<string>(['diagram-changed', 'diagram-missing', 'diagram-invalid']);

/** The reason of a server error: a conflict, a system code, or the HTTP status. */
function errorOf(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return 'server';
  const error = (e.error as Partial<ErrorResponse> | null)?.error;
  if (typeof error === 'string' && (CONFLICTS.has(error) || /^E[A-Z]+$/.test(error))) return error;
  return e.status === 0 ? 'offline' : 'server';
}
