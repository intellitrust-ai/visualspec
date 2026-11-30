import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findDiagramBlocks, replaceDiagramBlock } from '../src';

const spec = (file: string) =>
  readFileSync(new URL(`../../../spec/${file}`, import.meta.url), 'utf8');

describe('findDiagramBlocks', () => {
  it("trova i diagrammi di spec/requirements/model.md, nell'ordine del documento", () => {
    const blocks = findDiagramBlocks(spec('requirements/model.md'));
    expect(blocks.map((b) => b.code.split('\n')[0])).toEqual([
      'flowchart LR',
      'classDiagram',
      'classDiagram',
      'classDiagram',
      'classDiagram',
      'classDiagram',
    ]);
    expect(blocks.map((b) => b.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('riporta le righe del blocco nel file', () => {
    const text = 'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n';
    expect(findDiagramBlocks(text)).toEqual([
      { index: 0, code: 'flowchart LR\n  a --> b\n', startLine: 2, endLine: 6 },
    ]);
  });

  it('riconosce i blocchi delimitati da ~~~ e quelli dentro un elenco', () => {
    const text = '~~~mermaid\nflowchart TD\n~~~\n\n- voce\n\n  ```mermaid\n  classDiagram\n  ```\n';
    expect(findDiagramBlocks(text).map((b) => b.code)).toEqual([
      'flowchart TD\n',
      'classDiagram\n',
    ]);
  });

  it('non conta un blocco mermaid citato dentro un altro blocco di codice', () => {
    const text = '````markdown\n```mermaid\nflowchart LR\n```\n````\n';
    expect(findDiagramBlocks(text)).toEqual([]);
  });

  it('ignora gli altri linguaggi e tratta i fine riga \\r\\n come \\n', () => {
    const text = '```ts\nconst a = 1;\n```\r\n\r\n```mermaid\r\nflowchart LR\r\n```\r\n';
    expect(findDiagramBlocks(text)).toEqual([
      { index: 0, code: 'flowchart LR\n', startLine: 4, endLine: 7 },
    ]);
  });
});

describe('replaceDiagramBlock (ADR-004 D3)', () => {
  const doc =
    'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n\nTesto\n\n```mermaid\nclassDiagram\n```\n';

  it('sostituisce solo il contenuto del blocco: il resto resta identico', () => {
    const r = replaceDiagramBlock(doc, 0, 'flowchart LR\n  a --> b\n', 'flowchart TD\n  x --> y\n');
    expect(r).toEqual({
      text: 'Titolo\n\n```mermaid\nflowchart TD\n  x --> y\n```\n\nTesto\n\n```mermaid\nclassDiagram\n```\n',
    });
  });

  it('conserva i fine riga \\r\\n, il BOM e le righe senza fine riga in fondo', () => {
    const crlf = '﻿A\r\n\r\n```mermaid\r\nflowchart LR\r\n```\r\nfine';
    const r = replaceDiagramBlock(crlf, 0, 'flowchart LR\n', 'flowchart TD\na --> b');
    expect(r).toEqual({ text: '﻿A\r\n\r\n```mermaid\r\nflowchart TD\r\na --> b\r\n```\r\nfine' });
  });

  it('rientra le righe nuove come il blocco, dentro un elenco e in una citazione', () => {
    const list = '- voce\n\n  ```mermaid\n  classDiagram\n  ```\n';
    expect(replaceDiagramBlock(list, 0, 'classDiagram\n', 'classDiagram\n\n  A <|-- B\n')).toEqual({
      text: '- voce\n\n  ```mermaid\n  classDiagram\n\n    A <|-- B\n  ```\n',
    });
    const quote = '> ```mermaid\n> flowchart LR\n> ```\n';
    expect(replaceDiagramBlock(quote, 0, 'flowchart LR\n', 'flowchart TD\n')).toEqual({
      text: '> ```mermaid\n> flowchart TD\n> ```\n',
    });
  });

  it('scrive anche un blocco vuoto, e un blocco svuotato', () => {
    const empty = 'x\n\n```mermaid\n```\n';
    expect(replaceDiagramBlock(empty, 0, '', 'flowchart LR\n')).toEqual({
      text: 'x\n\n```mermaid\nflowchart LR\n```\n',
    });
    expect(replaceDiagramBlock(doc, 1, 'classDiagram\n', '')).toEqual({
      text: 'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n\nTesto\n\n```mermaid\n```\n',
    });
  });

  it('rifiuta un blocco cambiato, uno che non c’è più e un testo che chiuderebbe il blocco', () => {
    expect(replaceDiagramBlock(doc, 0, 'flowchart LR\n', 'x')).toEqual({ conflict: 'changed' });
    expect(replaceDiagramBlock(doc, 5, '', 'x')).toEqual({ conflict: 'missing' });
    expect(replaceDiagramBlock(doc, 1, 'classDiagram\n', 'classDiagram\n```\nfuori\n')).toEqual({
      conflict: 'invalid',
    });
  });
});
