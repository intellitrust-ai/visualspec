import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { syntheticProject } from '../../core/test/synthetic';
import { Project } from '../src/project/project';
import { tempFolder } from './helpers';

/**
 * Misura di riferimento dell'aggiornamento automatico (ADR-008 D1; PLAN-2, tappa 0): sul grafo sintetico del
 * Requisito 16, scritto su disco, si modifica un ADR e si aggiorna il progetto. È la misura che le tappe successive di
 * PLAN-2 non devono peggiorare: gli adattatori aggiungono chiamate nei passi generici. La soglia ha un ampio margine
 * per le macchine lente della CI; il tempo misurato è riportato nel nome del test.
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

describe('aggiornamento del grafo sintetico (ADR-008, Requisito 16)', () => {
  it(`dopo la modifica di un ADR: ${ms.toFixed(1)} ms`, () => {
    expect(project.text(adr)).toContain('Modifica 6.');
    expect(project.resolved.elements.has('ADR-017')).toBe(true);
    expect(ms).toBeLessThan(250);
  });
});
