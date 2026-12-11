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
/** Waits before trying to connect again: they grow up to the maximum and go back to the minimum when the connection succeeds. */
const RETRY_MIN = 500;
const RETRY_MAX = 10_000;

/** A notified change; `revision` tells two equal notices apart. */
export interface DocumentsChange {
  revision: number;
  /** The changed documents; `null` if everything may have changed (a reconnection after lost notices). */
  paths: string[] | null;
}
export interface LayoutChange {
  revision: number;
  /** The changed views; `null` if every view may have changed. */
  views: ViewId[] | null;
}

/**
 * The server's notices (ADR-008 D3): one WebSocket per tab, reopened when it drops. It exposes as signals the changes
 * caused by others (other tabs, editors, git); those caused by this tab are ignored, because it already knows them.
 * After a reconnection, if the server's revision is not the known one, it notifies that everything may have changed
 * (`paths: null`): something was missed. An opening is not notified: if the project changed the shell says so, as it
 * rereads the project; otherwise the user stays where they were.
 */
@Injectable({ providedIn: 'root' })
export class Live {
  private readonly window = inject(DOCUMENT).defaultView;
  /** This tab's identifier, in the requests that change something (`liveInterceptor`). */
  readonly tab = newTab(this.window);

  /** Project documents changed. */
  readonly documents = signal<DocumentsChange | null>(null);
  /** The layout of some views changed. */
  readonly layout = signal<LayoutChange | null>(null);
  /** A diagram file changed (in another tab, or from outside). */
  readonly diagram = signal<{ revision: number; path: string } | null>(null);
  /** A project was opened or closed (in another tab); the value grows at every notice. */
  readonly opening = signal(0);

  private revision: number | undefined;
  private retry = RETRY_MIN;
  private started = false;

  /** Opens the connection; called once, at application start (`main.ts`). */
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
        // A message that cannot be interpreted changes nothing.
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
    if (event.type === 'welcome') {
      this.retry = RETRY_MIN;
      // After a reconnection: if the server went ahead (or restarted), what is shown is reread.
      if (known !== undefined && known !== event.revision) {
        this.documents.set({ revision: event.revision, paths: null });
        this.layout.set({ revision: event.revision, views: null });
      }
      return;
    }
    if (event.source === this.tab) return;
    if (event.type === 'opened') this.opening.update((n) => n + 1);
    else if (event.type === 'project')
      this.documents.set({ revision: event.revision, paths: event.paths });
    else if (event.type === 'diagram')
      this.diagram.set({ revision: event.revision, path: event.path });
    else this.layout.set({ revision: event.revision, views: event.views });
  }
}

/**
 * Runs `run` at every new notice of `source` (e.g. `Live.documents`), not at the first read: a component created after
 * a notice does not redo the requests just made. Must be called in an injection context.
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

/** A resource to reread after a notice (`httpResource`). */
export interface Reloadable {
  isLoading: Signal<boolean>;
  reload(): boolean;
}

/**
 * Rereads a resource after a notice. If one of its requests is in flight, `reload()` does nothing and the incoming
 * answer may predate the change (e.g. a 404 for a view just created): it is reread as soon as it arrives. `stale` is
 * true as long as the resource's answer may be from before: whoever judges it (e.g. "the view no longer exists")
 * waits. It stays true until the new request has answered, because right after `reload()` the resource still shows the
 * old answer. Must be called in an injection context.
 */
export function reloader(resource: Reloadable): { reload(): void; stale: Signal<boolean> } {
  /** `waiting`: the request in flight is from before; `again`: reread, not started yet; `loading`: started. */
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

/** Adds the tab identifier to the API requests that change something (ADR-008 D3). */
export const liveInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method === 'GET' || !req.url.startsWith('/api/')) return next(req);
  return next(req.clone({ setHeaders: { [TAB_HEADER]: inject(Live).tab } }));
};

function newTab(w: Window | null): string {
  const c = w?.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
