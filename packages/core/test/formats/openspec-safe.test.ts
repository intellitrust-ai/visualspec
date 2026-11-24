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

// Prova realistica dell'adattatore OpenSpec su un progetto reale, in sola lettura e solo se presente sulla macchina
// (PLAN-2, tappa 5):
//   OPENSPEC_DOCS=/percorso/del/progetto npx vitest run test/formats/openspec-safe.test.ts
// Il percorso è la cartella che contiene `openspec/`; si legge solo quella. Nessun contenuto del progetto viene
// copiato nel repository.
const dir = process.env.OPENSPEC_DOCS;

describe.skipIf(!dir)('progetto OpenSpec reale (OPENSPEC_DOCS)', () => {
  it('si legge senza errori interni, con ogni vista, documento e dettaglio', () => {
    const files = projectFiles(join(dir!, 'openspec')).map((f) => ({
      ...f,
      path: `openspec/${f.path}`,
    }));
    const project = resolveProject(readProject(files, openspec));
    const textOf = (path: string) => files.find((f) => f.path === path)?.text ?? '';

    const roles = new Map<string, number>();
    for (const e of project.elements.values()) roles.set(e.role, (roles.get(e.role) ?? 0) + 1);
    const warnings = project.warnings;
    console.log(
      'elementi',
      Object.fromEntries(roles),
      `relazioni ${project.relations.length}, non risolti ${project.unresolved.length}, avvisi ${warnings.length}`,
    );
    for (const w of warnings)
      console.log(`  ${w.kind} ${w.path}:${w.line ?? ''} ${JSON.stringify(w.params)}`);

    expect(warnings.filter((w) => w.kind === 'errore-interno')).toEqual([]);
    expect(roles.get('cambiamento') ?? 0).toBeGreaterThan(0);
    for (const v of viewIds(project)) expect(projectView(project, v), v).toBeDefined();
    for (const f of project.content.files.filter((f) => f.kind === 'document'))
      expect(renderDocument(project, f.path, textOf(f.path)), f.path).toBeDefined();
    for (const e of project.elements.values())
      expect(elementDetail(project, e.id, textOf(e.path)), e.id).toBeDefined();
  });
});
