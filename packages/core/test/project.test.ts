import { describe, expect, it } from 'vitest';
import { allWarnings, readProject } from '../src';
import type { RequirementElement } from '../src/formats/architecture-centric/types';

describe('readProject', () => {
  it('merges the forms and, between duplicates, keeps the first in the expected order (Requirements 1.3 and 2.1)', () => {
    const p = readProject([
      {
        path: 'spec/requirements/REQ-1-file.md',
        text: '# Requisito 1 - Dal file\n\n## Requisito 1.1 - Figlio\n',
      },
      {
        path: 'spec/requirements.md',
        text: '# R\n\n## Requisito 1 - Dal file unico\n\n## Requisito 2 - Altro\n',
      },
      { path: 'spec/adr/ADR-001-a.md', text: '# ADR 1 - Da adr/\n\n## Decisioni\n\n### D1 - X\n' },
      {
        path: 'spec/decisions/ADR-001-a.md',
        text: '# ADR 1 - Da decisions/\n\n## Decisione\nY.\n',
      },
      { path: 'spec/decisions.md', text: '# D\n\n## ADR 001 - Da decisions.md\n' },
    ]);
    expect(p.elements.get('Req-1')!.title).toBe('Dal file unico');
    expect(p.elements.get('ADR-001')!.title).toBe('Da decisions.md');
    expect(p.elements.has('ADR-001/D1')).toBe(false); // the decisions of discarded ADRs do not stay
    expect(p.warnings.map((w) => [w.kind, w.path])).toEqual([
      ['duplicate-requirement', 'spec/requirements/REQ-1-file.md'],
      ['duplicate-adr', 'spec/decisions/ADR-001-a.md'],
      ['duplicate-adr', 'spec/adr/ADR-001-a.md'],
    ]);
  });

  it('between duplicate plans keeps the first in name order (Requirement 17)', () => {
    const p = readProject([
      { path: 'spec/plans/PLAN-1-b.md', text: '# PLAN 1 - Secondo\n' },
      { path: 'spec/plans/PLAN-01-a.md', text: '# PLAN 1 - Primo\n' },
    ]);
    expect(p.elements.get('PLAN-1')!.title).toBe('Primo');
    expect(p.warnings.filter((w) => w.kind === 'duplicate-plan').map((w) => w.path)).toEqual([
      'spec/plans/PLAN-1-b.md',
    ]);
  });

  it('among the folders with other names looks first in the main one (format-archcentric.md, section 1)', () => {
    const p = readProject([
      { path: 'spec/intents/REQ-1-c.md', text: '# Requisito 1 - Da intents/\n' },
      { path: 'spec/analysis/REQ-1-b.md', text: '# Requisito 1 - Da analysis/\n' },
      { path: 'spec/requirements/REQ-1-a.md', text: '# Requisito 1 - Da requirements/\n' },
      { path: 'spec/adr/ADR-001-c.md', text: '# ADR 1 - Da adr/\n' },
      { path: 'spec/design/ADR-001-b.md', text: '# ADR 1 - Da design/\n' },
      { path: 'spec/tasks/PLAN-1-c.md', text: '# PLAN 1 - Da tasks/\n' },
      { path: 'spec/implementation/PLAN-1-b.md', text: '# PLAN 1 - Da implementation/\n' },
      { path: 'spec/plans/PLAN-1-a.md', text: '# PLAN 1 - Da plans/\n' },
    ]);
    expect(p.elements.get('Req-1')!.title).toBe('Da requirements/');
    expect(p.elements.get('ADR-001')!.title).toBe('Da design/');
    expect(p.elements.get('PLAN-1')!.title).toBe('Da plans/');
    expect(p.warnings.map((w) => [w.kind, w.path])).toEqual([
      ['duplicate-requirement', 'spec/analysis/REQ-1-b.md'],
      ['duplicate-requirement', 'spec/intents/REQ-1-c.md'],
      ['duplicate-adr', 'spec/adr/ADR-001-c.md'],
      ['duplicate-plan', 'spec/implementation/PLAN-1-b.md'],
      ['duplicate-plan', 'spec/tasks/PLAN-1-c.md'],
    ]);
  });

  it('removes the decisions of a duplicate ADR also in the same decisions.md', () => {
    const p = readProject([
      {
        path: 'spec/decisions.md',
        text: '# D\n\n## ADR 1 - A\n### Decisioni\n1. uno\n\n## ADR 1 - B\n### Decisioni\n1. uno\n2. due\n',
      },
    ]);
    expect([...p.elements.keys()]).toEqual(['ADR-001', 'ADR-001/D1']);
    expect(p.elements.get('ADR-001/D1')!.line).toBe(5);
  });

  it('derives the hierarchy also across files (format-archcentric.md, section 3.4)', () => {
    const p = readProject([
      { path: 'spec/requirements.md', text: '## Requisito 1 - A\n\n## Requisito 1.2.3 - B\n' },
      { path: 'spec/requirements/REQ-1.2-c.md', text: '# C\n' },
    ]);
    const parent = (id: string) => (p.elements.get(id) as RequirementElement).parent;
    expect([parent('Req-1'), parent('Req-1.2'), parent('Req-1.2.3')]).toEqual([
      undefined,
      'Req-1',
      'Req-1.2',
    ]);
  });

  it('warns when there are no requirements or ADRs (Requirement 8.1), not plans or diagrams', () => {
    expect(
      allWarnings(readProject([{ path: 'README.md', text: '# x' }])).map((w) => w.kind),
    ).toEqual(['missing-requirements', 'missing-adrs']);
  });
});
