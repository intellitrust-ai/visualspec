import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  elementDetail,
  projectView,
  readProject,
  renderDocument,
  resolveProject,
  viewIds,
} from '../../src';
import { openspec } from '../../src/formats/openspec';
import { projectFiles } from '../helpers';

// Realistic test of the OpenSpec adapter on a real project, read-only and only if present on the machine
// (PLAN-2, stage 5):
//   OPENSPEC_DOCS=/path/to/project npx vitest run test/formats/openspec-safe.test.ts
// The path is the folder holding `openspec/`; only that is read. No content of the project is copied into the
// repository.
const dir = process.env.OPENSPEC_DOCS;

describe.skipIf(!dir)('real OpenSpec project (OPENSPEC_DOCS)', () => {
  it('reads without internal errors, with every view, document and detail', () => {
    const files = projectFiles(join(dir!, 'openspec')).map((f) => ({
      ...f,
      path: `openspec/${f.path}`,
    }));
    const project = resolveProject(readProject(files, openspec));
    const textOf = (path: string) => files.find((f) => f.path === path)?.text ?? '';

    const roles = new Map<string, number>();
    for (const e of project.elements.values()) roles.set(e.type, (roles.get(e.type) ?? 0) + 1);
    const warnings = project.warnings;
    console.log(
      'elementi',
      Object.fromEntries(roles),
      `relations ${project.relations.length}, unresolved ${project.unresolved.length}, warnings ${warnings.length}`,
    );
    for (const w of warnings)
      console.log(`  ${w.kind} ${w.path}:${w.line ?? ''} ${JSON.stringify(w.params)}`);

    expect(warnings.filter((w) => w.kind === 'internal-error')).toEqual([]);
    expect(roles.get('change') ?? 0).toBeGreaterThan(0);
    for (const v of viewIds(project)) expect(projectView(project, v), v).toBeDefined();
    for (const f of project.content.files.filter((f) => f.kind === 'document'))
      expect(renderDocument(project, f.path, textOf(f.path)), f.path).toBeDefined();
    for (const e of project.elements.values())
      expect(elementDetail(project, e.id, textOf(e.path)), e.id).toBeDefined();
  });
});
