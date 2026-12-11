import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findDiagramBlocks, replaceDiagramBlock } from '../src';

const spec = (file: string) =>
  readFileSync(new URL(`../../../spec/${file}`, import.meta.url), 'utf8');

describe('findDiagramBlocks', () => {
  it('finds the diagrams of spec/requirements/model.md, in document order', () => {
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

  it('gives the lines of the block in the file', () => {
    const text = 'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n';
    expect(findDiagramBlocks(text)).toEqual([
      { index: 0, code: 'flowchart LR\n  a --> b\n', startLine: 2, endLine: 6 },
    ]);
  });

  it('recognises blocks fenced with ~~~ and those inside a list', () => {
    const text = '~~~mermaid\nflowchart TD\n~~~\n\n- voce\n\n  ```mermaid\n  classDiagram\n  ```\n';
    expect(findDiagramBlocks(text).map((b) => b.code)).toEqual([
      'flowchart TD\n',
      'classDiagram\n',
    ]);
  });

  it('does not count a mermaid block quoted inside another code block', () => {
    const text = '````markdown\n```mermaid\nflowchart LR\n```\n````\n';
    expect(findDiagramBlocks(text)).toEqual([]);
  });

  it('ignores other languages and treats \\r\\n line endings as \\n', () => {
    const text = '```ts\nconst a = 1;\n```\r\n\r\n```mermaid\r\nflowchart LR\r\n```\r\n';
    expect(findDiagramBlocks(text)).toEqual([
      { index: 0, code: 'flowchart LR\n', startLine: 4, endLine: 7 },
    ]);
  });
});

describe('replaceDiagramBlock (ADR-004 D3)', () => {
  const doc =
    'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n\nTesto\n\n```mermaid\nclassDiagram\n```\n';

  it('replaces only the content of the block: the rest stays identical', () => {
    const r = replaceDiagramBlock(doc, 0, 'flowchart LR\n  a --> b\n', 'flowchart TD\n  x --> y\n');
    expect(r).toEqual({
      text: 'Titolo\n\n```mermaid\nflowchart TD\n  x --> y\n```\n\nTesto\n\n```mermaid\nclassDiagram\n```\n',
    });
  });

  it('keeps \\r\\n line endings, the BOM and the lines without a line ending at the end', () => {
    const crlf = '﻿A\r\n\r\n```mermaid\r\nflowchart LR\r\n```\r\nfine';
    const r = replaceDiagramBlock(crlf, 0, 'flowchart LR\n', 'flowchart TD\na --> b');
    expect(r).toEqual({ text: '﻿A\r\n\r\n```mermaid\r\nflowchart TD\r\na --> b\r\n```\r\nfine' });
  });

  it('indents the new lines like the block, inside a list and in a quote', () => {
    const list = '- voce\n\n  ```mermaid\n  classDiagram\n  ```\n';
    expect(replaceDiagramBlock(list, 0, 'classDiagram\n', 'classDiagram\n\n  A <|-- B\n')).toEqual({
      text: '- voce\n\n  ```mermaid\n  classDiagram\n\n    A <|-- B\n  ```\n',
    });
    const quote = '> ```mermaid\n> flowchart LR\n> ```\n';
    expect(replaceDiagramBlock(quote, 0, 'flowchart LR\n', 'flowchart TD\n')).toEqual({
      text: '> ```mermaid\n> flowchart TD\n> ```\n',
    });
  });

  it('writes an empty block too, and an emptied block', () => {
    const empty = 'x\n\n```mermaid\n```\n';
    expect(replaceDiagramBlock(empty, 0, '', 'flowchart LR\n')).toEqual({
      text: 'x\n\n```mermaid\nflowchart LR\n```\n',
    });
    expect(replaceDiagramBlock(doc, 1, 'classDiagram\n', '')).toEqual({
      text: 'Titolo\n\n```mermaid\nflowchart LR\n  a --> b\n```\n\nTesto\n\n```mermaid\n```\n',
    });
  });

  it('rejects a changed block, one that is no longer there and a text that would close the block', () => {
    expect(replaceDiagramBlock(doc, 0, 'flowchart LR\n', 'x')).toEqual({ conflict: 'changed' });
    expect(replaceDiagramBlock(doc, 5, '', 'x')).toEqual({ conflict: 'missing' });
    expect(replaceDiagramBlock(doc, 1, 'classDiagram\n', 'classDiagram\n```\nfuori\n')).toEqual({
      conflict: 'invalid',
    });
  });
});
