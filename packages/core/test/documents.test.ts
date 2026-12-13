import { describe, expect, it } from 'vitest';
import { readDocument, type Element, type FileClaim } from '../src';
import type {
  AdrElement,
  DecisionElement,
  RequirementElement,
} from '../src/formats/architecture-centric/types';

const doc = (kind: FileClaim['kind'], text: string, number?: number[], path = `spec/${kind}.md`) =>
  readDocument({ path, kind, ...(number ? { number } : {}) }, text);
const ids = (els: Element[]) => els.map((e) => e.id);
const kinds = (d: ReturnType<typeof doc>) => d.warnings.map((w) => w.kind);

describe('attribute block (format-archcentric.md, section 2.2)', () => {
  const text = `# Requisiti

## Requisito 1 - Accesso
- **Priorità:** 🔴 **Alta**
- **Stato:** ✅ **Accettato** dal PO il 2026-10-27
- **Correlato:** [ADR-1](./adr/ADR-001-a.md),
  [ADR-2](./adr/ADR-002-b.md) (spiegazione)
- **Note:** valore \`Req-9\` libero
Testo subito dopo, che cita Req-3.

Altro testo con Req-4.
`;
  const d = doc('requirements', text);
  const r = d.elements[0] as RequirementElement;

  it('reads names, values and continuation lines', () => {
    expect(r.attributes.map((a) => [a.name, a.value])).toEqual([
      ['Priorità', '🔴 **Alta**'],
      ['Stato', '✅ **Accettato** dal PO il 2026-10-27'],
      ['Correlato', '[ADR-1](./adr/ADR-001-a.md), [ADR-2](./adr/ADR-002-b.md) (spiegazione)'],
      ['Note', 'valore `Req-9` libero'],
    ]);
  });

  it('recognises status and priority ignoring emoji and formatting (format-archcentric.md, section 2.4)', () => {
    expect([r.status, r.values]).toEqual(['accepted', { priority: 'high' }]);
  });

  it('finds the citations in table cells, with their line', () => {
    const r2 = doc(
      'requirements',
      '# R\n\n## Requisito 1 - A\n\n| a | b |\n|---|---|\n| Req-2 | ADR-3 |\n',
    ).elements[0]!;
    expect(r2.references.map((x) => [x.target, x.line])).toEqual([
      ['Req-2', 7],
      ['ADR-003', 7],
    ]);
  });

  it('an attribute can continue with a nested list', () => {
    const r2 = doc(
      'requirements',
      '# R\n\n## Requisito 1 - A\n- **Correlato:**\n  - Req-2\n  - [ADR-3](./adr/ADR-003-c.md)\n\nTesto.\n',
    ).elements[0]!;
    expect(r2.attributes.map((a) => [a.value, a.references.map((x) => x.target)])).toEqual([
      ['Req-2 [ADR-3](./adr/ADR-003-c.md)', ['Req-2', 'ADR-003']],
    ]);
    expect(r2.references).toEqual([]);
  });

  it('attribute references are not citations; code does not count', () => {
    expect(r.attributes[2]!.references.map((x) => x.target)).toEqual(['ADR-001', 'ADR-002']);
    expect(r.attributes[3]!.references).toEqual([]);
    expect(r.references.map((x) => x.target)).toEqual(['Req-3', 'Req-4']);
  });

  it('warns about an unrecognised value (Requirement 1.2)', () => {
    const w = doc(
      'requirements',
      '## Requisito 1 - A\n- **Stato:** forse\n- **Priorità:** urgente\n',
    );
    expect(w.warnings.map((x) => [x.kind, x.line])).toEqual([
      ['unrecognised-value', 2],
      ['unrecognised-value', 3],
    ]);
  });
});

describe('requirements.md (format-archcentric.md, sections 3.1-3.5)', () => {
  it('reads the document title, requirements and headings with separators and emoji', () => {
    const d = doc(
      'requirements',
      '# Requisiti\n\nPreambolo Req-9.\n\n## Requisito 1 - Primo\n\n## Requirement 1.2. Secondo.\n\n## Requisito 3 🆕 — 🔴 Terzo\n\n### Dettaglio\nReq-1\n',
    );
    expect(d.title).toBe('Requisiti');
    expect(d.elements.map((e) => [e.id, e.title])).toEqual([
      ['Req-1', 'Primo'],
      ['Req-1.2', 'Secondo'],
      ['Req-3', 'Terzo'],
    ]);
    expect((d.elements[2] as RequirementElement).references.map((r) => r.target)).toEqual([
      'Req-1',
    ]);
  });

  it('ignores with a warning the level-2 headings that are not requirements, and duplicates (Requirements 1.1 and 1.3)', () => {
    const d = doc('requirements', '## Introduzione\n\n## Requisito 1 - A\n\n## Requisito 1 - B\n');
    expect(ids(d.elements)).toEqual(['Req-1']);
    expect(kinds(d)).toEqual(['unrecognised-title', 'duplicate-requirement']);
  });
});

describe('requirement file with its children (format-archcentric.md, section 3.6)', () => {
  const text = `# Requisito 1 - Accesso
- **Stato:** proposto

Testo del padre, Req-2.

## Requisito 1.1 - Blocco
Testo del figlio.

## Requisito 1.2.1 - Nipote

## Requisito 2.1 - Fuori posto
`;
  it('reads the main requirement and the children at any depth', () => {
    const d = doc('requirement-file', text, [1]);
    expect(d.elements.map((e) => [e.id, e.title, e.lineStart, e.lineEnd])).toEqual([
      ['Req-1', 'Accesso', 0, 5],
      ['Req-1.1', 'Blocco', 5, 8],
      ['Req-1.2.1', 'Nipote', 8, 10],
      ['Req-2.1', 'Fuori posto', 10, 12],
    ]);
    expect(d.elements[0]!.references.map((r) => r.target)).toEqual(['Req-2']);
    expect(kinds(d)).toEqual(['child-outside-file']);
  });

  it('the number in the file name wins over the heading; the heading may lack the number', () => {
    expect(kinds(doc('requirement-file', '# Requisito 4 - X\n', [1]))).toEqual(['number-mismatch']);
    const d = doc('requirement-file', '# Accesso con credenziali\n', [1]);
    expect([d.elements[0]!.id, d.elements[0]!.title, d.warnings]).toEqual([
      'Req-1',
      'Accesso con credenziali',
      [],
    ]);
  });

  it('warns about the missing title and the extra level-1 headings', () => {
    expect(kinds(doc('requirement-file', 'Solo testo\n', [1]))).toEqual(['missing-title']);
    const d = doc('requirement-file', '# A\n\n# Requisito 1.1 - B\n', [1]);
    expect([ids(d.elements), kinds(d)]).toEqual([['Req-1', 'Req-1.1'], ['extra-level-1-heading']]);
  });
});

describe('ADR file (format-archcentric.md, sections 4.1-4.4)', () => {
  const adr = (text: string, n = 5) => doc('adr-file', text, [n], `spec/adr/ADR-00${n}-x.md`);
  const decisions = (d: ReturnType<typeof adr>) =>
    d.elements
      .filter((e): e is DecisionElement => (e as DecisionElement).kind === 'decision')
      .map((e) => [e.id, e.title || e.summary]);

  it('free text: the whole section is D1', () => {
    const d = adr(
      '# ADR 005 - Token\n- **Stato:** accettato\n\n## Contesto\nPerché.\n\n## Decisione\nSi usano i token.\n',
    );
    const a = d.elements[0] as AdrElement;
    expect([a.id, a.title, a.status, a.sections.map((s) => s.type)]).toEqual([
      'ADR-005',
      'Token',
      'accepted',
      ['context', 'decisions'],
    ]);
    expect(decisions(d)).toEqual([['ADR-005/D1', 'Si usano i token.']]);
  });

  it('interrupted numbered list: it continues only if it resumes the numbering (format-archcentric.md, section 4.4)', () => {
    const d = adr(
      '# T\n\n## Decisioni\n1. Primo.\n\n```ts\ncodice\n```\n\n2. Secondo.\n3. Terzo.\n\n```ts\nx\n```\n\n1. Altro elenco.\n',
    );
    expect(decisions(d)).toEqual([
      ['ADR-005/D1', 'Primo.'],
      ['ADR-005/D2', 'Secondo.'],
      ['ADR-005/D3', 'Terzo.'],
    ]);
    expect(d.warnings.map((w) => [w.kind, w.line])).toEqual([['discontinuous-list', 17]]);
  });

  it('decisions written as headings can have attributes (format-archcentric.md, sections 2.2 and 4.4)', () => {
    const d = adr(
      '# T\n\n## Decisioni\n\n### D1 - Uno\n- **Soddisfa:** [Req-1](../requirements.md#req-1)\n\nVedi Req-2.\n\n### D2 - Due\n- **Etichetta**: non è un attributo, cita Req-3\n',
    );
    const [d1, d2] = d.elements.filter(
      (e): e is DecisionElement => (e as DecisionElement).kind === 'decision',
    );
    expect(d1!.attributes.map((a) => [a.name, a.references.map((r) => r.target)])).toEqual([
      ['Soddisfa', ['Req-1']],
    ]);
    expect(d1!.references.map((r) => r.target)).toEqual(['Req-2']);
    expect(d2!.attributes).toEqual([]);
    expect(d2!.references.map((r) => r.target)).toEqual(['Req-3']);
  });

  it('numbered list: every item is a decision', () => {
    expect(decisions(adr('# T\n\n## Decisioni\n1. Primo.\n2. Secondo.\n'))).toEqual([
      ['ADR-005/D1', 'Primo.'],
      ['ADR-005/D2', 'Secondo.'],
    ]);
  });

  it('### Dn subsections and ## Dn sections', () => {
    expect(decisions(adr('# T\n\n## Decisioni\n\n### D1. Uno\n\n### D2 - Due\n'))).toEqual([
      ['ADR-005/D1', 'Uno'],
      ['ADR-005/D2', 'Due'],
    ]);
    expect(
      decisions(adr('# T\n\n## Contesto\n\n## D1 — La linea `5.0`, esatta\n\n## D2 — Altro\n')),
    ).toEqual([
      ['ADR-005/D1', 'La linea 5.0, esatta'],
      ['ADR-005/D2', 'Altro'],
    ]);
  });

  it('a number with a letter is a decision added without renumbering (format-archcentric.md, section 4.4)', () => {
    const d = adr(
      '# T\n\n## Decisioni\n\n### D5 - Uno\n\n### D5B - Due\n\n### D6 - Tre\n\n### D5b - Di nuovo\n',
    );
    expect(decisions(d)).toEqual([
      ['ADR-005/D5', 'Uno'],
      ['ADR-005/D5b', 'Due'],
      ['ADR-005/D6', 'Tre'],
    ]);
    expect(d.warnings.map((w) => [w.kind, w.params])).toEqual([
      ['duplicate-decision', { id: 'ADR-005/D5b' }],
    ]);
    // More than one letter is not a number: the heading is not a decision.
    expect(decisions(adr('# T\n\n## Decisioni\n\n### D5bis - Uno\n'))).toEqual([]);
  });

  it('the decisions of an addendum continue the numbering, also after a list', () => {
    const d = adr(
      '# T\n\n## Decisioni\n1. Uno.\n2. Due.\n\n## Addendum 2026-11\n\n### D3 - Tre\nVedi D1.\n',
    );
    expect(decisions(d)).toEqual([
      ['ADR-005/D1', 'Uno.'],
      ['ADR-005/D2', 'Due.'],
      ['ADR-005/D3', 'Tre'],
    ]);
    expect(d.elements.find((e) => e.id === 'ADR-005/D3')!.references.map((r) => r.target)).toEqual([
      'ADR-005/D1',
    ]);
  });

  it('a link to `./NNNN-...md` written in an ADR of `adr/` points to an ADR (format-archcentric.md, section 6.1)', () => {
    const d = adr(
      '# T\n- **Correlato:** [ADR-0018](./0018-ciclo-vita.md), [nota](../docs/0019-x.md)\n',
    );
    // The other link is a link to a document, not a reference.
    const refs = d.elements[0]!.attributes[0]!.references;
    expect(refs.map((r) => r.target)).toEqual(['ADR-018']);
  });

  it('references outside the decisions belong to the ADR', () => {
    const d = adr('# T\n\n## Contesto\nReq-1.\n\n## Decisioni\n\n### D1 - Uno\nReq-2.\n');
    expect(d.elements.map((e) => [e.id, e.references.map((r) => r.target)])).toEqual([
      ['ADR-005', ['Req-1']],
      ['ADR-005/D1', ['Req-2']],
    ]);
  });

  it('an ADR without decisions produces no warnings', () => {
    const d = adr('# T\n\n## Contesto\nNiente.\n');
    expect([(d.elements[0] as AdrElement).decisions, d.warnings]).toEqual([[], []]);
  });

  it('warns about a number mismatch, a missing title, an extra level-1 heading and duplicate decisions (Requirements 2.1 and 2.2)', () => {
    expect(kinds(adr('# ADR 007 - X\n'))).toEqual(['number-mismatch']);
    expect(kinds(adr('Testo\n'))).toEqual(['missing-title']);
    expect(kinds(adr('# A\n\n# B\n'))).toEqual(['extra-level-1-heading']);
    const d = adr('# T\n\n## Decisioni\n\n### D1 - A\n\n### D1 - B\n');
    expect([decisions(d), kinds(d)]).toEqual([[['ADR-005/D1', 'A']], ['duplicate-decision']]);
  });
});

describe('decisions.md (format-archcentric.md, section 4.5)', () => {
  const text = `# Decisioni architetturali

Preambolo.

## ADR 001 - Token
- **Stato:** ✅ accettato

### Contesto
Req-1.

### Decisioni

#### D1. Si usano i token
Scadenza breve.

---

## ADR 002 - Due fattori
- **Presuppone:** [ADR-1](#adr-1)

### Decisione
Si aggiunge un secondo fattore (ADR-001 D1, D1).

## Note varie
`;
  const d = doc('decisions', text);

  it('reads one ADR per level-2 heading, with the inner headings one level lower', () => {
    expect(d.title).toBe('Decisioni architetturali');
    expect(d.elements.map((e) => [e.id, e.title || (e as DecisionElement).summary])).toEqual([
      ['ADR-001', 'Token'],
      ['ADR-001/D1', 'Si usano i token'],
      ['ADR-002', 'Due fattori'],
      ['ADR-002/D1', 'Si aggiunge un secondo fattore (ADR-001 D1, D1).'],
    ]);
  });

  it('resolves anchors and `Dn` against the ADR they are written in', () => {
    expect(d.elements[2]!.attributes[0]!.references.map((r) => r.target)).toEqual(['ADR-001']);
    expect(d.elements[3]!.references.map((r) => r.target)).toEqual(['ADR-001/D1', 'ADR-002/D1']);
  });

  it('ignores with a warning the level-2 headings that are not ADRs', () => {
    expect(kinds(d)).toEqual(['unrecognised-title']);
  });
});

describe('plans (format-archcentric.md, section 7)', () => {
  it('reads title, status, date and Realizza with the subtrees', () => {
    const d = doc(
      'plan-file',
      '# PLAN 2 - Ricerca\n- **Stato:** 🔵 in corso\n- **Data:** 2026-12-01\n- **Branch:** feature/x\n- **Realizza:** Req-11.*, [ADR-6 D2](../adr/ADR-006-x.md#d2)\n\n## Tappa 1\nVedi Req-3.\n',
      [2],
      'spec/plans/PLAN-2-ricerca.md',
    );
    const p = d.elements[0]!;
    expect([
      p.id,
      p.title,
      (p as { status?: string }).status,
      (p as { date?: string }).date,
    ]).toEqual(['PLAN-2', 'Ricerca', 'in-progress', '2026-12-01']);
    expect(
      p.attributes.find((a) => a.name === 'Realizza')!.references.map((r) => [r.target, r.subtree]),
    ).toEqual([
      ['Req-11', true],
      ['ADR-006/D2', false],
    ]);
    expect(p.references.map((r) => r.target)).toEqual(['Req-3']);
  });

  it('recognises several subtrees in a row, which markdown-it would read as emphasis', () => {
    const d = doc(
      'plan-file',
      '# PLAN 1 - X\n- **Realizza:** Req-1.*, Req-2.*, Req-3.*, Req-4\n',
      [1],
    );
    expect(
      d.elements[0]!.attributes[0]!.references.map((r) => r.target + (r.subtree ? '.*' : '')),
    ).toEqual(['Req-1.*', 'Req-2.*', 'Req-3.*', 'Req-4']);
  });

  it('recognises the subtree with the asterisk written as `\\*` (format-archcentric.md, section 6.3)', () => {
    const d = doc('plan-file', '# PLAN 1 - X\n- **Realizza:** Req-1.\\*, Req-2.\\*\n', [1]);
    expect(
      d.elements[0]!.attributes[0]!.references.map((r) => r.target + (r.subtree ? '.*' : '')),
    ).toEqual(['Req-1.*', 'Req-2.*']);
  });
});

describe('tolerance (Requirement 14)', () => {
  it('no document makes reading fail', () => {
    for (const kind of [
      'requirements',
      'requirement-file',
      'decisions',
      'adr-file',
      'plan-file',
      'markdown',
    ] as const) {
      for (const text of [
        '',
        '﻿',
        '#',
        '## \n- **:**',
        '```\n# non chiuso',
        '- **A:** [x](\n',
        '\r\n\r\n#\r\n',
      ]) {
        expect(() => doc(kind, text, [1])).not.toThrow();
      }
    }
  });
});
