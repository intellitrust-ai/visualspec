import { describe, expect, it } from 'vitest';
import { readProject, relationType, resolveProject, statusOf, type ProjectFile } from '../src';

const resolve = (files: ProjectFile[]) => resolveProject(readProject(files));
const rels = (p: ReturnType<typeof resolve>) =>
  p.relations.map((r) => `${r.from}>${r.type}>${r.to}`);

const requirements: ProjectFile = {
  path: 'spec/requirements.md',
  text: `# Requisiti

## Requisito 1 - Uno

## Requisito 1.1 - Figlio

## Requisito 1.1.1 - Nipote

## Requisito 2 - Due
- **Deriva da:** Req-1
- **Implementa in parte:** Req-1.1

Cita Req-1 due volte: Req-1. Cita anche se stesso: Req-2.
`,
};

describe('tipi di relazione (format-archcentric.md, sezione 6.3)', () => {
  // Un tipo noto ha il suo identificatore; un nome non riconosciuto è un tipo a sé, con il nome scritto come etichetta
  // (ADR-013 D2).
  it.each([
    ['Correlato', 'related', undefined],
    ['Related', 'related', undefined],
    ['Depends on', 'depends-on', undefined],
    ['Implements', 'implements', undefined],
    ['Derived from', 'derives-from', undefined],
    ['Supera', 'supersedes', undefined],
    ['Supersede', 'supersedes', undefined],
    ['Superata da', 'superseded-by', undefined],
    ['Superato in parte da', 'superato-in-parte-da', 'Superato in parte da'],
    ['Priorità', 'priorita', 'Priorità'],
    ['Citation', 'attribute-citation', 'Citation'],
    ['containment', 'attribute-containment', 'containment'],
    // Un nome scritto con il trattino non è il tipo noto, e non deve diventarlo.
    ['Superseded-by', 'attribute-superseded-by', 'Superseded-by'],
    ['Depends-on', 'attribute-depends-on', 'Depends-on'],
    // Né le operazioni delle delta di OpenSpec (ADR-014 D5).
    ['Adds', 'attribute-adds', 'Adds'],
    ['Modifies', 'attribute-modifies', 'Modifies'],
  ])('%s → %s', (name, type, label) => {
    expect(relationType(name)).toEqual({ kind: 'typed', type, ...(label ? { label } : {}) });
  });
});

describe('risoluzione (model.md, sezione 4)', () => {
  it('ricava le relazioni tipizzate e le citazioni, unendo i riferimenti uguali e scartando quelli a se stesso', () => {
    const p = resolve([requirements]);
    expect(rels(p)).toEqual([
      'Req-2>derives-from>Req-1',
      'Req-2>implementa-in-parte>Req-1.1',
      'Req-2>citation>Req-1',
    ]);
    const citation = p.relations.find((r) => r.type === 'citation')!;
    expect(citation.sources.map((s) => s.line)).toEqual([13, 13]);
    expect(p.relations[0]!.sources[0]).toEqual({
      path: 'spec/requirements.md',
      line: 10,
      form: 'text',
      attribute: 'Deriva da',
    });
    expect(p.outgoing.get('Req-2')).toHaveLength(3);
    expect(p.incoming.get('Req-1')!.map((r) => r.type)).toEqual(['derives-from', 'citation']);
  });

  it("l'origine è l'elemento più specifico: la decisione, se il riferimento è nel suo testo", () => {
    const p = resolve([
      requirements,
      {
        path: 'spec/adr/ADR-001-a.md',
        text: '# ADR 1 - A\n- **Soddisfa:** Req-1\n\nContesto che cita Req-2.\n\n## Decisioni\n\n### D1 - Uno\n- **Soddisfa:** Req-1.1\n\nCita Req-2 e D2.\n\n### D2 - Due\n',
      },
    ]);
    expect(rels(p).filter((r) => r.startsWith('ADR'))).toEqual([
      'ADR-001>satisfies>Req-1',
      'ADR-001>citation>Req-2',
      'ADR-001/D1>satisfies>Req-1.1',
      'ADR-001/D1>citation>Req-2',
      'ADR-001/D1>citation>ADR-001/D2',
    ]);
  });

  it('espande `Req-N.*` verso Req-N e tutti i suoi discendenti, segnando il sottoalbero', () => {
    const p = resolve([
      requirements,
      { path: 'spec/plans/PLAN-1-a.md', text: '# PLAN 1 - A\n- **Realizza:** Req-1.*, Req-2\n' },
    ]);
    const plan = p.outgoing.get('PLAN-1')!;
    expect(plan.map((r) => [r.to, r.sources[0]!.subtree])).toEqual([
      ['Req-1', 'Req-1'],
      ['Req-1.1', 'Req-1'],
      ['Req-1.1.1', 'Req-1'],
      ['Req-2', undefined],
    ]);
    expect(p.children.get('Req-1')).toEqual(['Req-1.1']);
  });

  it('segnala i riferimenti non risolti, compreso `Req-N.*` senza Req-N (Requisito 9.3)', () => {
    const p = resolve([
      requirements,
      {
        path: 'spec/plans/PLAN-1-a.md',
        text: '# PLAN 1 - A\n- **Realizza:** Req-9, Req-1.1.*, Req-3.*\n\nVedi ADR-7 D2.\n',
      },
      {
        path: 'spec/requirements/REQ-3-x.md',
        text: '# Senza numero\n\n## Requisito 3.1 - Figlio\n',
      },
    ]);
    // Req-3 esiste (dal nome del file), quindi `Req-3.*` è risolto; Req-9 e ADR-007/D2 no.
    expect(p.unresolved.map((u) => [u.target, u.line, u.attribute])).toEqual([
      ['Req-9', 2, 'Realizza'],
      ['ADR-007/D2', 4, undefined],
    ]);
    expect(p.warnings.filter((w) => w.kind === 'riferimento-non-risolto')).toEqual([
      {
        kind: 'riferimento-non-risolto',
        params: { target: 'Req-9' },
        path: 'spec/plans/PLAN-1-a.md',
        line: 2,
        element: 'PLAN-1',
      },
      expect.objectContaining({ line: 4, element: 'PLAN-1' }),
    ]);
  });

  it('`Req-N.*` senza Req-N non è risolto, anche se esistono requisiti che iniziano per N', () => {
    const p = resolve([
      { path: 'spec/requirements.md', text: '# R\n\n## Requisito 5.1 - Orfano\n' },
      { path: 'spec/plans/PLAN-1-a.md', text: '# PLAN 1 - A\n- **Realizza:** Req-5.*\n' },
    ]);
    expect(p.relations).toEqual([]);
    expect(p.unresolved.map((u) => u.target)).toEqual(['Req-5.*']);
  });

  it('un ADR è superato per stato, come destinazione di Sostituisce o come origine di Superato da', () => {
    const adr = (n: number, attrs: string) => ({
      path: `spec/adr/ADR-00${n}-x.md`,
      text: `# ADR ${n} - X\n${attrs}\n`,
    });
    const p = resolve([
      adr(1, '- **Stato:** ⛔ superato'),
      adr(2, '- **Superato da:** ADR-5'),
      adr(3, ''),
      adr(4, '- **Supersedes:** ADR-3'),
      adr(5, '- **Sostituisce:** ADR-2'),
      adr(6, '- **Superato in parte da:** ADR-5'),
    ]);
    const status = (id: string) => statusOf(p, p.elements.get(id)!);
    expect(['ADR-001', 'ADR-002', 'ADR-003', 'ADR-004', 'ADR-006'].map(status)).toEqual([
      'superseded',
      'superseded',
      'superseded',
      undefined,
      undefined,
    ]);
  });

  it('stato, priorità e data non sono attributi di relazione; lo stato superato indica chi sostituisce', () => {
    const p = resolve([
      {
        path: 'spec/adr/ADR-001-a.md',
        text: '# ADR 1 - A\n- **Stato:** ⛔ Superato il 2026-10-27 da [ADR-2](./ADR-002-b.md)\n',
      },
      {
        path: 'spec/adr/ADR-002-b.md',
        text: '# ADR 2 - B\n- **Status:** accepted, see ADR-3\n- **Data:** 2026-01-01 (ADR-1)\n',
      },
      { path: 'spec/adr/ADR-003-c.md', text: '# ADR 3 - C\n' },
    ]);
    expect(rels(p)).toEqual([
      'ADR-001>superseded-by>ADR-002',
      'ADR-002>citation>ADR-003',
      'ADR-002>citation>ADR-001',
    ]);
    expect(p.relations[0]!.label).toBeUndefined();
    expect(p.relations[0]!.sources[0]!.attribute).toBe('Stato');
    expect(statusOf(p, p.elements.get('ADR-001')!)).toBe('superseded');
    expect(statusOf(p, p.elements.get('ADR-002')!)).toBe('accepted');
  });

  it('raccoglie gli avvisi della lettura e quelli della risoluzione', () => {
    const p = resolve([
      { path: 'spec/requirements.md', text: '# R\n\n## Requisito 1 - A\nVedi Req-2.\n' },
    ]);
    expect(p.warnings.map((w) => w.kind)).toEqual(['adr-mancanti', 'riferimento-non-risolto']);
  });
});
