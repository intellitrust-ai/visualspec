import { InjectionToken } from '@angular/core';
import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

/** Whoever computes the layout of an ELK graph. In the client it is a web worker (ADR-007 D1); in tests it can be replaced. */
export interface LayoutEngine {
  layout(graph: ElkNode): Promise<ElkNode>;
}

export class WorkerLayoutEngine implements LayoutEngine {
  private elk: InstanceType<typeof ELK> | undefined;
  /** Rejected if the worker does not load: elkjs does not listen to the `error` event and its promises would stay open. */
  private broken: Promise<never> | undefined;

  layout(graph: ElkNode): Promise<ElkNode> {
    if (!this.elk || !this.broken) {
      let fail: (e: Error) => void = () => undefined;
      const broken = new Promise<never>((_, reject) => (fail = reject));
      broken.catch(() => undefined); // rejected even if no layout is waiting for it
      const elk = new ELK({
        workerFactory: () => {
          const worker = new Worker(new URL('./elk.worker', import.meta.url), { type: 'module' });
          worker.addEventListener('error', (e) => {
            fail(
              new Error(`The layout worker is not available${e.message ? `: ${e.message}` : ''}`),
            );
            elk.terminateWorker();
            // At the next layout a new worker is tried.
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
