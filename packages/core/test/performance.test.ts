import { describe, expect, it } from 'vitest';
import { projectView, readProject, resolveProject, viewIds } from '../src';
import { syntheticProject } from './synthetic';
import { ac } from '../src/formats/architecture-centric/types';

/** Il tempo migliore su alcune esecuzioni, in millisecondi: misura il codice, non i disturbi della macchina. */
function best<T>(f: () => T, runs = 5): { ms: number; result: T } {
  let ms = Infinity;
  let result!: T;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    result = f();
    ms = Math.min(ms, performance.now() - t);
  }
  return { ms, result };
}

// Requisito 16 e ADR-006 D3: la risoluzione riparte da capo a ogni modifica e la proiezione si calcola a ogni
// richiesta di vista, quindi devono costare pochi millisecondi con 300 requisiti e 50 ADR. Le soglie hanno un ampio
// margine per le macchine lente della CI; i tempi misurati sono riportati nel nome del test.
describe('grafo sintetico (Requisito 16)', () => {
  const files = syntheticProject();
  const read = best(() => readProject(files));
  const resolved = best(() => resolveProject(read.result));
  const project = resolved.result;
  const all = best(() => projectView(project, 'all', { citations: true })!);
  const every = best(() => viewIds(project).map((id) => projectView(project, id)!));

  it('ha le dimensioni del grafo dei prototipi', () => {
    const els = [...project.elements.values()].map(ac);
    expect(els.filter((e) => e.kind === 'requirement')).toHaveLength(300);
    expect(els.filter((e) => e.kind === 'adr')).toHaveLength(50);
    expect(els.filter((e) => e.kind === 'decision').length).toBeGreaterThan(150);
    expect(project.unresolved).toEqual([]);
    expect(all.result.nodes).toHaveLength(350);
    expect(every.result).toHaveLength(viewIds(project).length);
  });

  it(`lettura ${read.ms.toFixed(1)} ms, risoluzione ${resolved.ms.toFixed(1)} ms`, () => {
    expect(read.ms).toBeLessThan(1000);
    expect(resolved.ms).toBeLessThan(100);
  });

  it(`vista d'insieme ${all.ms.toFixed(1)} ms, tutte le ${every.result.length} viste ${every.ms.toFixed(1)} ms`, () => {
    expect(all.ms).toBeLessThan(100);
    expect(every.ms / every.result.length).toBeLessThan(50);
  });
});
