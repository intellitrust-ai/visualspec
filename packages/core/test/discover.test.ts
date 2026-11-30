import { describe, expect, it } from 'vitest';
import { discoverFiles } from '../src';
import type { AcClaim } from '../src/formats/architecture-centric/types';

describe('discoverFiles (format-archcentric.md, sezione 1)', () => {
  it('usa spec/ come cartella delle specifiche e riconosce tutte le forme', () => {
    const { specRoot, files } = discoverFiles([
      'README.md',
      'spec/requirements.md',
      'spec/requirements/REQ-1-autenticazione.md',
      'spec/requirements/REQ-002.1-dettaglio.md',
      'spec/requirements/model.md',
      'spec/decisions.md',
      'spec/decisions/ADR-001-token.md',
      'spec/adr/0002-due-fattori.md',
      'spec/adr/registro.md',
      'spec/plans/PLAN-1-prima.md',
      'spec/plans/note.md',
      'spec/model/analisi.mermaid',
      'spec/visualspec.layout',
      'spec/.bozze/segreto.md',
      'spec/node_modules/pacchetto/README.md',
      'spec/immagine.png',
    ]);
    expect(specRoot).toBe('spec');
    expect(files.map((f) => [f.path, f.kind, (f as AcClaim).number])).toEqual([
      ['spec/adr/0002-due-fattori.md', 'adr-file', [2]],
      ['spec/adr/registro.md', 'markdown', undefined],
      ['spec/decisions.md', 'decisions', undefined],
      ['spec/decisions/ADR-001-token.md', 'adr-file', [1]],
      ['spec/model/analisi.mermaid', 'diagram', undefined],
      ['spec/plans/PLAN-1-prima.md', 'plan-file', [1]],
      ['spec/plans/note.md', 'markdown', undefined],
      ['spec/requirements.md', 'requirements', undefined],
      ['spec/requirements/REQ-002.1-dettaglio.md', 'requirement-file', [2, 1]],
      ['spec/requirements/REQ-1-autenticazione.md', 'requirement-file', [1]],
      ['spec/requirements/model.md', 'markdown', undefined],
      ['spec/visualspec.layout', 'layout', undefined],
    ]);
  });

  it('senza spec/ usa la cartella del progetto', () => {
    const { specRoot, files } = discoverFiles(['requirements.md', 'adr/ADR-001-a.md']);
    expect(specRoot).toBe('');
    expect(files.map((f) => f.kind)).toEqual(['adr-file', 'requirements']);
  });

  it('riconosce le cartelle con gli altri nomi, senza distinguere maiuscole e minuscole', () => {
    const { files } = discoverFiles([
      'spec/analysis/REQ-1-a.md',
      'spec/Intents/REQ-2-b.md',
      'spec/design/0003-c.md',
      'spec/implementation/PLAN-1-d.md',
      'spec/tasks/PLAN-2-e.md',
      'spec/tasks/note.md',
    ]);
    expect(files.map((f) => [f.path, f.kind, (f as AcClaim).number])).toEqual([
      ['spec/Intents/REQ-2-b.md', 'requirement-file', [2]],
      ['spec/analysis/REQ-1-a.md', 'requirement-file', [1]],
      ['spec/design/0003-c.md', 'adr-file', [3]],
      ['spec/implementation/PLAN-1-d.md', 'plan-file', [1]],
      ['spec/tasks/PLAN-2-e.md', 'plan-file', [2]],
      ['spec/tasks/note.md', 'markdown', undefined],
    ]);
  });

  it('riconosce requisiti e ADR solo nelle loro cartelle', () => {
    const { files } = discoverFiles(['spec/altro/ADR-001-x.md', 'spec/REQ-1-x.md']);
    expect(files.map((f) => f.kind)).toEqual(['markdown', 'markdown']);
  });
});
