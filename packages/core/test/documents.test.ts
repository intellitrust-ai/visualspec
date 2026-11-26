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

describe('blocco di attributi (format-archcentric.md, sezione 2.2)', () => {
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

  it('legge nomi, valori e righe di continuazione', () => {
    expect(r.attributes.map((a) => [a.name, a.value])).toEqual([
      ['Priorità', '🔴 **Alta**'],
      ['Stato', '✅ **Accettato** dal PO il 2026-10-27'],
      ['Correlato', '[ADR-1](./adr/ADR-001-a.md), [ADR-2](./adr/ADR-002-b.md) (spiegazione)'],
      ['Note', 'valore `Req-9` libero'],
    ]);
  });

  it('riconosce stato e priorità ignorando emoji e formattazione (format-archcentric.md, sezione 2.4)', () => {
    expect([r.status, r.priority]).toEqual(['accettato', 'alta']);
  });

  it('trova le citazioni nelle celle delle tabelle, con la loro riga', () => {
    const r2 = doc(
      'requirements',
      '# R\n\n## Requisito 1 - A\n\n| a | b |\n|---|---|\n| Req-2 | ADR-3 |\n',
    ).elements[0]!;
    expect(r2.references.map((x) => [x.target, x.line])).toEqual([
      ['Req-2', 7],
      ['ADR-003', 7],
    ]);
  });

  it('un attributo può continuare con un elenco annidato', () => {
    const r2 = doc(
      'requirements',
      '# R\n\n## Requisito 1 - A\n- **Correlato:**\n  - Req-2\n  - [ADR-3](./adr/ADR-003-c.md)\n\nTesto.\n',
    ).elements[0]!;
    expect(r2.attributes.map((a) => [a.value, a.references.map((x) => x.target)])).toEqual([
      ['Req-2 [ADR-3](./adr/ADR-003-c.md)', ['Req-2', 'ADR-003']],
    ]);
    expect(r2.references).toEqual([]);
  });

  it('i riferimenti degli attributi non sono citazioni; il codice non conta', () => {
    expect(r.attributes[2]!.references.map((x) => x.target)).toEqual(['ADR-001', 'ADR-002']);
    expect(r.attributes[3]!.references).toEqual([]);
    expect(r.references.map((x) => x.target)).toEqual(['Req-3', 'Req-4']);
  });

  it('segnala un valore non riconosciuto (Requisito 1.2)', () => {
    const w = doc(
      'requirements',
      '## Requisito 1 - A\n- **Stato:** forse\n- **Priorità:** urgente\n',
    );
    expect(w.warnings.map((x) => [x.kind, x.line])).toEqual([
      ['valore-non-riconosciuto', 2],
      ['valore-non-riconosciuto', 3],
    ]);
  });
});

describe('requirements.md (format-archcentric.md, sezioni 3.1-3.5)', () => {
  it('legge titolo del documento, requisiti e titoli con separatori ed emoji', () => {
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

  it('ignora con un avviso i titoli di livello 2 che non sono requisiti, e i duplicati (Requisiti 1.1 e 1.3)', () => {
    const d = doc('requirements', '## Introduzione\n\n## Requisito 1 - A\n\n## Requisito 1 - B\n');
    expect(ids(d.elements)).toEqual(['Req-1']);
    expect(kinds(d)).toEqual(['titolo-non-riconosciuto', 'requisito-duplicato']);
  });
});

describe('file di requisito con i suoi figli (format-archcentric.md, sezione 3.6)', () => {
  const text = `# Requisito 1 - Accesso
- **Stato:** proposto

Testo del padre, Req-2.

## Requisito 1.1 - Blocco
Testo del figlio.

## Requisito 1.2.1 - Nipote

## Requisito 2.1 - Fuori posto
`;
  it('legge il requisito principale e i figli a qualunque profondità', () => {
    const d = doc('requirement-file', text, [1]);
    expect(d.elements.map((e) => [e.id, e.title, e.lineStart, e.lineEnd])).toEqual([
      ['Req-1', 'Accesso', 0, 5],
      ['Req-1.1', 'Blocco', 5, 8],
      ['Req-1.2.1', 'Nipote', 8, 10],
      ['Req-2.1', 'Fuori posto', 10, 12],
    ]);
    expect(d.elements[0]!.references.map((r) => r.target)).toEqual(['Req-2']);
    expect(kinds(d)).toEqual(['figlio-fuori-dal-file']);
  });

  it('il numero del nome del file vale sul titolo; il titolo può non avere il numero', () => {
    expect(kinds(doc('requirement-file', '# Requisito 4 - X\n', [1]))).toEqual(['numero-diverso']);
    const d = doc('requirement-file', '# Accesso con credenziali\n', [1]);
    expect([d.elements[0]!.id, d.elements[0]!.title, d.warnings]).toEqual([
      'Req-1',
      'Accesso con credenziali',
      [],
    ]);
  });

  it('segnala il titolo mancante e i titoli di livello 1 in più', () => {
    expect(kinds(doc('requirement-file', 'Solo testo\n', [1]))).toEqual(['titolo-mancante']);
    const d = doc('requirement-file', '# A\n\n# Requisito 1.1 - B\n', [1]);
    expect([ids(d.elements), kinds(d)]).toEqual([
      ['Req-1', 'Req-1.1'],
      ['titolo-livello-1-in-piu'],
    ]);
  });
});

describe('file di ADR (format-archcentric.md, sezioni 4.1-4.4)', () => {
  const adr = (text: string, n = 5) => doc('adr-file', text, [n], `spec/adr/ADR-00${n}-x.md`);
  const decisions = (d: ReturnType<typeof adr>) =>
    d.elements
      .filter((e): e is DecisionElement => (e as DecisionElement).kind === 'decision')
      .map((e) => [e.id, e.title || e.summary]);

  it('testo libero: la sezione intera è D1', () => {
    const d = adr(
      '# ADR 005 - Token\n- **Stato:** accettato\n\n## Contesto\nPerché.\n\n## Decisione\nSi usano i token.\n',
    );
    const a = d.elements[0] as AdrElement;
    expect([a.id, a.title, a.status, a.sections.map((s) => s.type)]).toEqual([
      'ADR-005',
      'Token',
      'accettato',
      ['contesto', 'decisioni'],
    ]);
    expect(decisions(d)).toEqual([['ADR-005/D1', 'Si usano i token.']]);
  });

  it('elenco numerato interrotto: continua solo se riprende la numerazione (format-archcentric.md, sezione 4.4)', () => {
    const d = adr(
      '# T\n\n## Decisioni\n1. Primo.\n\n```ts\ncodice\n```\n\n2. Secondo.\n3. Terzo.\n\n```ts\nx\n```\n\n1. Altro elenco.\n',
    );
    expect(decisions(d)).toEqual([
      ['ADR-005/D1', 'Primo.'],
      ['ADR-005/D2', 'Secondo.'],
      ['ADR-005/D3', 'Terzo.'],
    ]);
    expect(d.warnings.map((w) => [w.kind, w.line])).toEqual([['elenco-non-continuo', 17]]);
  });

  it('le decisioni scritte come titolo possono avere attributi (format-archcentric.md, sezioni 2.2 e 4.4)', () => {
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

  it('elenco numerato: ogni voce è una decisione', () => {
    expect(decisions(adr('# T\n\n## Decisioni\n1. Primo.\n2. Secondo.\n'))).toEqual([
      ['ADR-005/D1', 'Primo.'],
      ['ADR-005/D2', 'Secondo.'],
    ]);
  });

  it('sottosezioni ### Dn e sezioni ## Dn', () => {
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

  it('le decisioni di un addendum continuano la numerazione, anche dopo un elenco', () => {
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

  it('un link a `./NNNN-...md` scritto in un ADR di `adr/` indica un ADR (format-archcentric.md, sezione 6.1)', () => {
    const d = adr(
      '# T\n- **Correlato:** [ADR-0018](./0018-ciclo-vita.md), [nota](../docs/0019-x.md)\n',
    );
    // L'altro link resta per percorso: è un riferimento solo se il file è di un altro formato (ADR-012 D5).
    const refs = d.elements[0]!.attributes[0]!.references;
    expect(refs.map((r) => (r.byPath ? `@${r.target}` : r.target))).toEqual([
      'ADR-018',
      '@spec/docs/0019-x.md',
    ]);
  });

  it("i riferimenti fuori dalle decisioni appartengono all'ADR", () => {
    const d = adr('# T\n\n## Contesto\nReq-1.\n\n## Decisioni\n\n### D1 - Uno\nReq-2.\n');
    expect(d.elements.map((e) => [e.id, e.references.map((r) => r.target)])).toEqual([
      ['ADR-005', ['Req-1']],
      ['ADR-005/D1', ['Req-2']],
    ]);
  });

  it('un ADR senza decisioni non produce avvisi', () => {
    const d = adr('# T\n\n## Contesto\nNiente.\n');
    expect([(d.elements[0] as AdrElement).decisions, d.warnings]).toEqual([[], []]);
  });

  it('segnala numero diverso, titolo mancante, titolo di livello 1 in più e decisioni duplicate (Requisiti 2.1 e 2.2)', () => {
    expect(kinds(adr('# ADR 007 - X\n'))).toEqual(['numero-diverso']);
    expect(kinds(adr('Testo\n'))).toEqual(['titolo-mancante']);
    expect(kinds(adr('# A\n\n# B\n'))).toEqual(['titolo-livello-1-in-piu']);
    const d = adr('# T\n\n## Decisioni\n\n### D1 - A\n\n### D1 - B\n');
    expect([decisions(d), kinds(d)]).toEqual([[['ADR-005/D1', 'A']], ['decisione-duplicata']]);
  });
});

describe('decisions.md (format-archcentric.md, sezione 4.5)', () => {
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

  it('legge un ADR per titolo di livello 2, con i titoli interni abbassati di un livello', () => {
    expect(d.title).toBe('Decisioni architetturali');
    expect(d.elements.map((e) => [e.id, e.title || (e as DecisionElement).summary])).toEqual([
      ['ADR-001', 'Token'],
      ['ADR-001/D1', 'Si usano i token'],
      ['ADR-002', 'Due fattori'],
      ['ADR-002/D1', 'Si aggiunge un secondo fattore (ADR-001 D1, D1).'],
    ]);
  });

  it("risolve ancore e `Dn` rispetto all'ADR in cui sono scritti", () => {
    expect(d.elements[2]!.attributes[0]!.references.map((r) => r.target)).toEqual(['ADR-001']);
    expect(d.elements[3]!.references.map((r) => r.target)).toEqual(['ADR-001/D1', 'ADR-002/D1']);
  });

  it('ignora con un avviso i titoli di livello 2 che non sono ADR', () => {
    expect(kinds(d)).toEqual(['titolo-non-riconosciuto']);
  });
});

describe('piani (format-archcentric.md, sezione 7)', () => {
  it('legge titolo, stato, data e Realizza con i sottoalberi', () => {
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
    ]).toEqual(['PLAN-2', 'Ricerca', 'in corso', '2026-12-01']);
    expect(
      p.attributes.find((a) => a.name === 'Realizza')!.references.map((r) => [r.target, r.subtree]),
    ).toEqual([
      ['Req-11', true],
      ['ADR-006/D2', false],
    ]);
    expect(p.references.map((r) => r.target)).toEqual(['Req-3']);
  });

  it('riconosce più sottoalberi di seguito, che markdown-it leggerebbe come enfasi', () => {
    const d = doc(
      'plan-file',
      '# PLAN 1 - X\n- **Realizza:** Req-1.*, Req-2.*, Req-3.*, Req-4\n',
      [1],
    );
    expect(
      d.elements[0]!.attributes[0]!.references.map((r) => r.target + (r.subtree ? '.*' : '')),
    ).toEqual(['Req-1.*', 'Req-2.*', 'Req-3.*', 'Req-4']);
  });

  it("riconosce il sottoalbero con l'asterisco scritto come `\\*` (format-archcentric.md, sezione 6.3)", () => {
    const d = doc('plan-file', '# PLAN 1 - X\n- **Realizza:** Req-1.\\*, Req-2.\\*\n', [1]);
    expect(
      d.elements[0]!.attributes[0]!.references.map((r) => r.target + (r.subtree ? '.*' : '')),
    ).toEqual(['Req-1.*', 'Req-2.*']);
  });
});

describe('tolleranza (Requisito 14)', () => {
  it('nessun documento fa fallire la lettura', () => {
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
