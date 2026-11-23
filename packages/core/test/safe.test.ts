import { describe, expect, it } from 'vitest';
import { allWarnings, readProject } from '../src';
import { ac } from '../src/formats/architecture-centric/types';
import { projectFiles } from './helpers';

// Prova realistica sugli ADR di un altro progetto, in sola lettura e solo se presenti sulla macchina:
//   SAFE_DOCS=/percorso/della/cartella/dei/documenti npx vitest run test/safe.test.ts
// Nessun contenuto di quel progetto viene copiato nel repository.
const dir = process.env.SAFE_DOCS;

describe.skipIf(!dir)('progetto reale (SAFE_DOCS)', () => {
  it('si legge senza errori interni e riconosce gli ADR', () => {
    const project = readProject(projectFiles(dir!));
    const warnings = allWarnings(project);
    const byKind = new Map<string, number>();
    for (const w of warnings) byKind.set(w.kind, (byKind.get(w.kind) ?? 0) + 1);
    const els = [...project.elements.values()].map(ac);
    console.log(
      `ADR ${els.filter((e) => e.kind === 'adr').length}, decisioni ${els.filter((e) => e.kind === 'decision').length},`,
      `avvisi`,
      Object.fromEntries(byKind),
    );
    for (const w of warnings)
      console.log(`  ${w.kind} ${w.path}:${w.line ?? ''} ${JSON.stringify(w.params)}`);
    expect(warnings.filter((w) => w.kind === 'errore-interno')).toEqual([]);
    expect(els.some((e) => e.kind === 'adr')).toBe(true);
  });
});
