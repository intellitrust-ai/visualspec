import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  ErrorResponse,
  LayoutDirection,
  LayoutRequest,
  LayoutResponse,
  OrphansResponse,
  ViewId,
} from '@visualspec/protocol';
import { firstValueFrom } from 'rxjs';
import type { LayoutChange } from './diagram';

/**
 * Saving the layout on the server (ADR-001). Requests leave one at a time, in the order they arrive: the reset of a
 * view cannot overtake a save of the same view still in progress.
 */
@Injectable({ providedIn: 'root' })
export class LayoutStore {
  private readonly http = inject(HttpClient);
  private queue: Promise<unknown> = Promise.resolve();

  save(change: LayoutChange): Promise<LayoutResponse> {
    const body: LayoutRequest = change;
    return this.enqueue(() => this.http.put<LayoutResponse>('/api/layout', body));
  }

  /**
   * Takes the view back to the automatic layout (Requirement 5.1), in the given direction; without a direction, in the
   * default one (ADR-007 D2).
   */
  reset(view: ViewId, direction?: LayoutDirection): Promise<LayoutResponse> {
    const params: Record<string, string> = direction ? { view, direction } : { view };
    return this.enqueue(() => this.http.delete<LayoutResponse>('/api/layout', { params }));
  }

  /** Deletes the orphan entries of all views (Requirement 5.1; ADR-001 D4). */
  removeOrphans(): Promise<OrphansResponse> {
    return this.enqueue(() => this.http.post<OrphansResponse>('/api/layout/orphans', null));
  }

  /** Resolves when the requests already sent have ended, successfully or not. */
  idle(): Promise<void> {
    return this.queue.then(
      () => {},
      () => {},
    );
  }

  private enqueue<T>(request: () => ReturnType<HttpClient['get']>): Promise<T> {
    const next = this.queue.catch(() => {}).then(() => firstValueFrom(request()) as Promise<T>);
    this.queue = next;
    return next;
  }
}

/**
 * The reason a save failed: the code of a system error (e.g. `EACCES`), which the client translates as in the
 * warnings, or a category. The server's messages are in English only and are not shown (Requirement 18).
 */
export type SaveFailure = 'offline' | 'stale' | 'rejected' | 'server' | (string & {});

export function errorReason(e: unknown): SaveFailure {
  if (!(e instanceof HttpErrorResponse)) return 'server';
  const code = (e.error as Partial<ErrorResponse> | null)?.error;
  if (typeof code === 'string' && /^E[A-Z]+$/.test(code)) return code;
  if (e.status === 0) return 'offline';
  // The view or the project is no longer on the server.
  if (e.status === 404 || e.status === 409) return 'stale';
  if (e.status >= 400 && e.status < 500) return 'rejected';
  return 'server';
}
