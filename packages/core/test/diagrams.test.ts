import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findDiagramBlocks } from '../src';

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
    ]);
    expect(blocks.map((b) => b.index)).toEqual([0, 1, 2, 3]);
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
