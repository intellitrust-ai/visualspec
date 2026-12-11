import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { syntheticProject } from '../../core/test/synthetic';
import { Project } from '../src/project/project';
import { tempFolder } from './helpers';

/**
 * Reference measure of auto refresh (ADR-008 D1; PLAN-2, stage 0): on the synthetic graph of Requirement 16, written to
 * disk, an ADR is changed and the project refreshed. It is the measure the later PLAN-2 stages must not worsen: the
 * adapters add calls in the generic steps. The threshold has a wide margin for slow CI machines; the measured time is
 * given in the test name.
 */
const root = tempFolder(Object.fromEntries(syntheticProject().map((f) => [f.path, f.text ?? ''])));
const project = await Project.open(root);
const adr = 'spec/adr/ADR-017-sintetico.md';
const original = readFileSync(join(root, adr), 'utf8');

let ms = Infinity;
for (let i = 0; i < 7; i++) {
  writeFileSync(join(root, adr), `${original}\nModifica ${i}.\n`);
  const t = performance.now();
  await project.refresh([adr]);
  ms = Math.min(ms, performance.now() - t);
}

describe('refresh of the synthetic graph (ADR-008, Requirement 16)', () => {
  it(`after changing an ADR: ${ms.toFixed(1)} ms`, () => {
    expect(project.text(adr)).toContain('Modifica 6.');
    expect(project.resolved.elements.has('ADR-017')).toBe(true);
    expect(ms).toBeLessThan(250);
  });
});
