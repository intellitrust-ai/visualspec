import { InjectionToken } from '@angular/core';
import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

/** Chi calcola il layout di un grafo ELK. Nel client è un web worker (ADR-007 D1); nei test è sostituibile. */
export interface LayoutEngine {
  layout(graph: ElkNode): Promise<ElkNode>;
}

export class WorkerLayoutEngine implements LayoutEngine {
  private elk: InstanceType<typeof ELK> | undefined;

  layout(graph: ElkNode): Promise<ElkNode> {
    this.elk ??= new ELK({
      workerFactory: () => new Worker(new URL('./elk.worker', import.meta.url), { type: 'module' }),
    });
    return this.elk.layout(graph);
  }
}

export const LAYOUT_ENGINE = new InjectionToken<LayoutEngine>('LayoutEngine', {
  providedIn: 'root',
  factory: () => new WorkerLayoutEngine(),
});
