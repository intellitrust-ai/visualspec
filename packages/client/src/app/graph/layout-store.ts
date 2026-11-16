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
 * Il salvataggio del layout sul server (ADR-001). Le richieste partono una alla volta, nell'ordine in cui arrivano:
 * il ripristino di una vista non può superare un salvataggio della stessa vista ancora in corso.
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
   * Riporta la vista al layout automatico (Requisito 5.1), nella direzione indicata; senza direzione, in quella
   * predefinita (ADR-007 D2).
   */
  reset(view: ViewId, direction?: LayoutDirection): Promise<LayoutResponse> {
    const params: Record<string, string> = direction ? { view, direction } : { view };
    return this.enqueue(() => this.http.delete<LayoutResponse>('/api/layout', { params }));
  }

  /** Elimina le voci orfane di tutte le viste (Requisito 5.1; ADR-001 D4). */
  removeOrphans(): Promise<OrphansResponse> {
    return this.enqueue(() => this.http.post<OrphansResponse>('/api/layout/orphans', null));
  }

  private enqueue<T>(request: () => ReturnType<HttpClient['get']>): Promise<T> {
    const next = this.queue.catch(() => {}).then(() => firstValueFrom(request()) as Promise<T>);
    this.queue = next;
    return next;
  }
}

/** Il motivo di un errore del server, da mostrare. */
export function errorReason(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const body = e.error as Partial<ErrorResponse> | null;
    return body?.error ?? e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
