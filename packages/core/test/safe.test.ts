import { describe, expect, it } from 'vitest';
import { allWarnings, readProject } from '../src';
import { ac } from '../src/formats/architecture-centric/types';
import { projectFiles } from './helpers';

// Realistic test on the ADRs of another project, read-only and only if present on the machine:
//   SAFE_DOCS=/path/to/documents/folder npx vitest run test/safe.test.ts
// No content of that project is copied into the repository.
const dir = process.env.SAFE_DOCS;

describe.skipIf(!dir)('real project (SAFE_DOCS)', () => {
  it('reads without internal errors and recognises the ADRs', () => {
    const project = readProject(projectFiles(dir!));
    const warnings = allWarnings(project);
    const byKind = new Map<string, number>();
    for (const w of warnings) byKind.set(w.kind, (byKind.get(w.kind) ?? 0) + 1);
    const els = [...project.elements.values()].map(ac);
    console.log(
      `ADR ${els.filter((e) => e.kind === 'adr').length}, decisions ${els.filter((e) => e.kind === 'decision').length},`,
      `warnings`,
      Object.fromEntries(byKind),
    );
    for (const w of warnings)
      console.log(`  ${w.kind} ${w.path}:${w.line ?? ''} ${JSON.stringify(w.params)}`);
    expect(warnings.filter((w) => w.kind === 'internal-error')).toEqual([]);
    expect(els.some((e) => e.kind === 'adr')).toBe(true);
  });
});
