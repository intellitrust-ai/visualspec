import { InjectionToken } from '@angular/core';
import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

/** Chi calcola il layout di un grafo ELK. Nel client è un web worker (ADR-007 D1); nei test è sostituibile. */
export interface LayoutEngine {
  layout(graph: ElkNode): Promise<ElkNode>;
}

export class WorkerLayoutEngine implements LayoutEngine {
  private elk: InstanceType<typeof ELK> | undefined;
  /** Rifiutata se il worker non si carica: elkjs non ascolta l'evento `error` e le sue promesse resterebbero aperte. */
  private broken: Promise<never> | undefined;

  layout(graph: ElkNode): Promise<ElkNode> {
    if (!this.elk || !this.broken) {
      let fail: (e: Error) => void = () => undefined;
      const broken = new Promise<never>((_, reject) => (fail = reject));
      broken.catch(() => undefined); // rifiutata anche se nessun layout la sta aspettando
      const elk = new ELK({
        workerFactory: () => {
          const worker = new Worker(new URL('./elk.worker', import.meta.url), { type: 'module' });
          worker.addEventListener('error', (e) => {
            fail(
              new Error(
                `Il worker del layout non è disponibile${e.message ? `: ${e.message}` : ''}`,
              ),
            );
            elk.terminateWorker();
            // Al prossimo layout si prova con un worker nuovo.
            if (this.elk === elk) this.elk = this.broken = undefined;
          });
          return worker;
        },
      });
      this.elk = elk;
      this.broken = broken;
    }
    return Promise.race([this.elk.layout(graph), this.broken]);
  }
}

export const LAYOUT_ENGINE = new InjectionToken<LayoutEngine>('LayoutEngine', {
  providedIn: 'root',
  factory: () => new WorkerLayoutEngine(),
});
