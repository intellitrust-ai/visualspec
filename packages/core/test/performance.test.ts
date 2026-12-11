import { describe, expect, it } from 'vitest';
import { projectView, readProject, resolveProject, viewIds } from '../src';
import { syntheticProject } from './synthetic';
import { ac } from '../src/formats/architecture-centric/types';

/** The best time over a few runs, in milliseconds: it measures the code, not the machine's noise. */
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

// Requirement 16 and ADR-006 D3: resolution starts from scratch at every change and projection is computed at every
// view request, so they must cost a few milliseconds with 300 requirements and 50 ADRs. The thresholds have a wide
// margin for slow CI machines; the measured times are given in the test name.
describe('synthetic graph (Requirement 16)', () => {
  const files = syntheticProject();
  const read = best(() => readProject(files));
  const resolved = best(() => resolveProject(read.result));
  const project = resolved.result;
  const all = best(() => projectView(project, 'all', { citations: true })!);
  const every = best(() => viewIds(project).map((id) => projectView(project, id)!));

  it('has the size of the synthetic graph', () => {
    const els = [...project.elements.values()].map(ac);
    expect(els.filter((e) => e.kind === 'requirement')).toHaveLength(300);
    expect(els.filter((e) => e.kind === 'adr')).toHaveLength(50);
    expect(els.filter((e) => e.kind === 'decision').length).toBeGreaterThan(150);
    expect(project.unresolved).toEqual([]);
    expect(all.result.nodes).toHaveLength(350);
    expect(every.result).toHaveLength(viewIds(project).length);
  });

  it(`reading ${read.ms.toFixed(1)} ms, resolution ${resolved.ms.toFixed(1)} ms`, () => {
    expect(read.ms).toBeLessThan(1000);
    expect(resolved.ms).toBeLessThan(100);
  });

  it(`overview ${all.ms.toFixed(1)} ms, all ${every.result.length} views ${every.ms.toFixed(1)} ms`, () => {
    expect(all.ms).toBeLessThan(100);
    expect(every.ms / every.result.length).toBeLessThan(50);
  });
});
