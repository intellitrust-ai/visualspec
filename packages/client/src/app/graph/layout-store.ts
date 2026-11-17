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

  /** Si risolve quando le richieste già partite sono finite, riuscite o no. */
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
 * Il motivo di un salvataggio non riuscito: il codice di un errore del sistema (es. `EACCES`), che il client traduce
 * come negli avvisi, oppure una categoria. I messaggi del server sono in italiano e non si mostrano (Requisito 18).
 */
export type SaveFailure = 'offline' | 'stale' | 'rejected' | 'server' | (string & {});

export function errorReason(e: unknown): SaveFailure {
  if (!(e instanceof HttpErrorResponse)) return 'server';
  const code = (e.error as Partial<ErrorResponse> | null)?.error;
  if (typeof code === 'string' && /^E[A-Z]+$/.test(code)) return code;
  if (e.status === 0) return 'offline';
  // La vista o il progetto non ci sono più sul server.
  if (e.status === 404 || e.status === 409) return 'stale';
  if (e.status >= 400 && e.status < 500) return 'rejected';
  return 'server';
}
