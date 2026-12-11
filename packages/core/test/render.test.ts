import { describe, expect, it } from 'vitest';
import {
  elementDetail,
  fileList,
  findDiagramBlocks,
  readProject,
  relativeFile,
  renderDocument,
  resolveProject,
  type ProjectFile,
} from '../src';
import { projectFiles, repoRoot } from './helpers';

const files: ProjectFile[] = [
  {
    path: 'spec/requirements.md',
    text: `# Requisiti

## Requisito 1 - Accesso
- **Priorità:** alta
- **Correlato:** [ADR-1](./adr/ADR-001-token.md), Req-9

Vedi ADR 1 D2, \`Req-2\` nel codice e [il modello](./model.md#viste).
Il riferimento continua: ADR-001
D1.

## Requisito 1.1 - Blocco
Testo <b>ammesso</b>, <span>non ammesso</span> e [esterno](https://example.com).
`,
  },
  {
    path: 'spec/adr/ADR-001-token.md',
    text: `# ADR 001 - Token
- **Stato:** accettato

## Decisioni

### D1 - Token brevi
Vedi D2 e Req-1.

\`\`\`mermaid
graph LR
  A --> B
\`\`\`

### D2 - Rinnovo
- **Soddisfa:** Req-1.1

\`\`\`mermaid
graph TD
  C --> D
\`\`\`
`,
  },
  {
    path: 'spec/decisions.md',
    text: `# Decisioni

## ADR 002 - Primo
Vedi D1.

### D1 - Uno

## ADR 003 - Secondo
Vedi D1.

### D1 - Uno
`,
  },
  {
    path: 'spec/model.md',
    text: '# Modello\n\nCita Req-1 e PLAN 7.\n\n```ts\nconst a = 1;\n```\n\n---\n',
  },
  { path: 'spec/model/dominio.mermaid', text: 'graph LR\n  A --> B\n' },
  {
    path: 'spec/requirements/REQ-2-ricerca.md',
    text: '# Requisito 2 - Ricerca\n- **Stato:** proposto\n',
  },
];
const project = resolveProject(readProject(files));
const text = (path: string) => files.find((f) => f.path === path)!.text!;
const doc = (path: string) => renderDocument(project, path, text(path))!;
const refs = (html: string) => [...html.matchAll(/data-ref="([^"]+)"/g)].map((m) => m[1]);

describe('document in HTML (Requirement 4.3; ADR-006 D1 and D2)', () => {
  it('marks the references, links and identifiers in the text, but not code or headings', () => {
    const { html } = doc('spec/requirements.md');
    expect(refs(html)).toEqual(['ADR-001', 'Req-9', 'ADR-001/D2', 'ADR-001/D1']);
    expect(html).toContain('<a href="./adr/ADR-001-token.md" class="vs-ref" data-ref="ADR-001">');
    expect(html).toContain('<a href="#" class="vs-ref vs-unresolved" data-ref="Req-9">Req-9</a>');
    expect(html).toContain('<code>Req-2</code>');
    // An identifier continuing on the next line is a single reference, as in reading.
    expect(html).toContain('data-ref="ADR-001/D1">ADR-001\nD1</a>');
  });

  it('a reference crossing formatting or a hard break is a single one, as in reading', () => {
    const files: ProjectFile[] = [
      {
        path: 'spec/adr/ADR-001-x.md',
        text: '# ADR 001 - X\n\n## Decisioni\n\n### D3 - Tre\n\nVedi ADR-004 **D3** e *ADR-004 D2*.\nPoi ADR-004\\\nD1.\n',
      },
      {
        path: 'spec/plans/PLAN-1-p.md',
        text: '# PLAN 1 - P\n\nRealizza Req-1.*, Req-2.* e *poi* altro.\n',
      },
    ];
    const p = resolveProject(readProject(files));
    const read = p.content.documents.flatMap((d) =>
      d.elements.flatMap((e) => e.references.map((r) => r.target)),
    );
    expect(read).toEqual(['ADR-004/D3', 'ADR-004/D2', 'ADR-004/D1', 'Req-1', 'Req-2']);

    const adr = renderDocument(p, files[0]!.path, files[0]!.text!)!.html;
    expect([...new Set(refs(adr))]).toEqual(['ADR-004/D3', 'ADR-004/D2', 'ADR-004/D1']);
    expect(adr).toContain(
      '<a href="#" class="vs-ref vs-unresolved" data-ref="ADR-004/D3">ADR-004 </a><strong><a href="#" class="vs-ref vs-unresolved" data-ref="ADR-004/D3">D3</a></strong>',
    );
    expect(adr).toContain(
      '<em><a href="#" class="vs-ref vs-unresolved" data-ref="ADR-004/D2">ADR-004 D2</a></em>',
    );
    expect(adr).toContain('data-ref="ADR-004/D1">ADR-004</a><br />');

    // `Req-1.*` stays written as it is: the two `*` do not become emphasis.
    const plan = renderDocument(p, files[1]!.path, files[1]!.text!)!.html;
    expect(plan).toContain('data-ref="Req-1">Req-1.*</a>, <a');
    expect(plan).toContain('data-ref="Req-2">Req-2.*</a> e <em>poi</em> altro');
  });

  it('of the HTML written in documents only the allowed tags pass; external links open in another tab', () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<b>ammesso</b>, &lt;span&gt;non ammesso&lt;/span&gt;');
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">',
    );
  });

  it('links to other project files lead to their document view', () => {
    expect(doc('spec/requirements.md').html).toContain(
      '<a href="./model.md#viste" data-path="spec/model.md">',
    );
  });

  it('marks the heading that opens each element, to go from the graph view to the document', () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<h2 data-element="Req-1" data-line="3">');
    expect(html).toContain('<h2 data-element="Req-1.1" data-line="11">');
    expect(doc('spec/adr/ADR-001-token.md').html).toContain(
      '<h3 data-element="ADR-001/D2" data-line="14">',
    );
  });

  it('marks the line of top-level blocks, to reach the document from a warning', () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<h1 data-line="1">Requisiti</h1>');
    expect(html).toContain('<ul data-line="4">\n<li><strong>');
    expect(html).toContain('<p data-line="7">Vedi');
    // Blocks without nested content too: code and horizontal rules.
    const model = doc('spec/model.md').html;
    expect(model).toContain('<pre><code data-line="5" class="language-ts">');
    expect(model).toContain('<hr data-line="9" />');
    // In the detail panel the lines are not needed.
    expect(elementDetail(project, 'Req-1', text('spec/requirements.md'))!.html).not.toContain(
      'data-line',
    );
  });

  it('`Dn` names a decision of the ADR holding the text, in decisions.md too', () => {
    expect(refs(doc('spec/decisions.md').html)).toEqual(['ADR-002/D1', 'ADR-003/D1']);
    expect(refs(doc('spec/adr/ADR-001-token.md').html)).toEqual(['ADR-001/D2', 'Req-1', 'Req-1.1']);
  });

  it('diagram blocks are placeholders numbered as in findDiagramBlocks', () => {
    const d = doc('spec/adr/ADR-001-token.md');
    const blocks = findDiagramBlocks(text('spec/adr/ADR-001-token.md'));
    expect(d.diagrams).toEqual(blocks.map(({ index, code }) => ({ index, code })));
    expect(d.html).toContain(
      '<div class="vs-diagram" data-diagram="0" data-line="9"><pre><code>graph LR',
    );
    expect(d.html).toContain('<div class="vs-diagram" data-diagram="1" data-line="17">');
  });

  it("only the project's markdown documents are rendered", () => {
    expect(renderDocument(project, 'spec/model/dominio.mermaid', '')).toBeUndefined();
    expect(renderDocument(project, 'spec/altro.md', '')).toBeUndefined();
    expect(doc('spec/model.md').html).toContain('data-ref="PLAN-7"');
  });

  it('resolves relative links without leaving the project', () => {
    expect(relativeFile('spec/adr/ADR-001.md', '../model.md#x')).toBe('spec/model.md');
    expect(relativeFile('spec/adr/ADR-001.md', './d%20e.md')).toBe('spec/adr/d e.md');
    expect(relativeFile('spec/a.md', '../../etc/passwd')).toBeUndefined();
    expect(relativeFile('spec/a.md', 'https://example.com')).toBeUndefined();
    expect(relativeFile('spec/a.md', '#ancora')).toBeUndefined();
  });
});

describe('the documents of spec/', () => {
  const spec = projectFiles(repoRoot).filter((f) => f.path.startsWith('spec/'));
  const resolved = resolveProject(readProject(spec));

  it('every reference read is clickable in the document view (ADR-006 D1)', () => {
    for (const d of resolved.content.documents) {
      const read = new Set(
        d.elements.flatMap((e) => [
          ...e.references.map((r) => r.target),
          ...e.attributes.flatMap((a) => a.references.map((r) => r.target)),
        ]),
      );
      const shown = new Set(
        refs(renderDocument(resolved, d.path, spec.find((f) => f.path === d.path)!.text!)!.html),
      );
      expect([d.path, [...read].filter((id) => !shown.has(id))]).toEqual([d.path, []]);
    }
  });
});

describe('detail of an element (Requirement 10)', () => {
  it('attributes in HTML, text without heading or attributes, relations and unresolved references', () => {
    const d = elementDetail(project, 'Req-1', text('spec/requirements.md'))!;
    expect(d.attributes.map((a) => a.name)).toEqual(['Priorità', 'Correlato']);
    expect(d.attributes[1]!.html).toContain('data-ref="ADR-001"');
    expect(d.html).not.toContain('Priorità');
    expect(d.html).not.toContain('<h2');
    expect(d.html).toContain('data-ref="ADR-001/D2"');
    expect(d.values).toEqual({ priority: 'high' });
    expect(d.children).toEqual(['Req-1.1']);
    expect(d.view).toBe('Req-1');
    expect(d.outgoing.map((r) => `${r.type}>${r.element.id}`)).toEqual([
      'related>ADR-001',
      'citation>ADR-001/D2',
      'citation>ADR-001/D1',
    ]);
    expect(d.incoming.map((r) => `${r.element.id}>${r.type}`)).toEqual(['ADR-001/D1>citation']);
    expect(d.unresolved).toEqual([
      { target: 'Req-9', path: 'spec/requirements.md', line: 5, attribute: 'Correlato' },
    ]);
    expect(d.warnings.map((w) => w.kind)).toEqual(['unresolved-reference']);
  });

  it('a decision: its ADR, the diagrams numbered as in the document', () => {
    const d = elementDetail(project, 'ADR-001/D2', text('spec/adr/ADR-001-token.md'))!;
    expect([d.parent, d.parts, d.children]).toEqual(['ADR-001', undefined, undefined]);
    expect(d.view).toBe('ADR-001');
    expect(d.diagrams.map((x) => x.index)).toEqual([1]);
    expect(d.html).toContain('data-diagram="1"');
    expect(d.attributes.map((a) => a.name)).toEqual(['Soddisfa']);
  });

  it("a decision written as a list item: the item's content, without the number", () => {
    const files: ProjectFile[] = [
      {
        path: 'spec/adr/ADR-005-x.md',
        text: '# ADR 005 - X\n\n## Decisioni\n\n1. Usare token brevi, vedi D2.\n\n   Secondo paragrafo.\n   - un punto\n2. Rinnovarli.\n',
      },
    ];
    const p = resolveProject(readProject(files));
    const d = elementDetail(p, 'ADR-005/D1', files[0]!.text!)!;
    expect(d.summary).toBe('Usare token brevi, vedi D2.');
    expect(d.html).not.toContain('<ol');
    expect(d.html).not.toContain('<li>Usare');
    expect(d.html).toContain(
      '<p>Usare token brevi, vedi <a href="#" class="vs-ref" data-ref="ADR-005/D2">D2</a>.</p>',
    );
    expect(d.html).toContain('<p>Secondo paragrafo.</p>\n<ul>\n<li>un punto</li>');
    expect(elementDetail(p, 'ADR-005/D2', files[0]!.text!)!.html).toBe('<p>Rinnovarli.</p>\n');
  });

  it('an ADR: decisions, sections and status', () => {
    const d = elementDetail(project, 'ADR-001', text('spec/adr/ADR-001-token.md'))!;
    expect(d.parts).toEqual(['ADR-001/D1', 'ADR-001/D2']);
    expect(d.sections?.map((s) => s.type)).toEqual(['decisions']);
    expect(d.status).toBe('accepted');
  });

  it('an element that does not exist has no detail', () => {
    expect(elementDetail(project, 'Req-99', '')).toBeUndefined();
  });
});

describe('file list (Requirement 4)', () => {
  const list = fileList(project);
  const entry = (path: string) => list.files.find((f) => f.path === path)!;

  it("the project's relation types, for the filter: known ones first, without citations", () => {
    const p = resolveProject(
      readProject([
        {
          path: 'spec/requirements.md',
          text: '# R\n\n## Requisito 1 - A\n- **Verifica:** Req-2\n- **Deriva da:** Req-2\n- **Correlato:** Req-2\n\nCita Req-2.\n\n## Requisito 2 - B\n',
        },
      ]),
    );
    expect(fileList(p).relationTypes).toEqual([
      { type: 'related' },
      { type: 'derives-from' },
      { type: 'verifica', label: 'Verifica' },
    ]);
  });

  it('the folders with a view; the files with title, status and view (ADR-012 D5)', () => {
    expect(list.folders).toEqual([
      { path: 'spec/adr', view: 'dir:adr' },
      { path: 'spec/requirements', view: 'dir:requirements' },
    ]);
    expect(list.files.map((f) => f.path)).toEqual([
      'spec/adr/ADR-001-token.md',
      'spec/decisions.md',
      'spec/model.md',
      'spec/model/dominio.mermaid',
      'spec/requirements.md',
      'spec/requirements/REQ-2-ricerca.md',
    ]);
    expect(entry('spec/adr/ADR-001-token.md')).toMatchObject({
      kind: 'document',
      title: 'Token',
      view: 'ADR-001',
      type: 'adr',
      element: { id: 'ADR-001', type: 'adr', status: 'accepted', line: 1 },
    });
    expect(entry('spec/requirements/REQ-2-ricerca.md')).toMatchObject({
      view: 'Req-2',
      element: { id: 'Req-2', status: 'proposed' },
    });
    // A document with a single main element (Req-1 with its children) opens the element's view.
    expect(entry('spec/requirements.md')).toMatchObject({
      view: 'Req-1',
      element: { id: 'Req-1' },
    });
    expect(entry('spec/model.md')).toEqual({
      path: 'spec/model.md',
      kind: 'markdown',
      title: 'Modello',
      warnings: [],
    });
  });

  it('under a document with several main elements, like decisions.md, its elements with their view', () => {
    expect(entry('spec/decisions.md').view).toBe('doc:decisions.md');
    expect(entry('spec/decisions.md').entries?.map((a) => [a.id, a.view, a.line])).toEqual([
      ['ADR-002', 'ADR-002', 3],
      ['ADR-003', 'ADR-003', 8],
    ]);
  });

  it('warnings sit on the file they refer to', () => {
    expect(entry('spec/requirements.md').warnings.map((w) => w.kind)).toEqual([
      'unresolved-reference',
    ]);
    expect(entry('spec/model.md').warnings).toEqual([]);
  });
});

describe('encoding (ADR-006 D4)', () => {
  it('a file with invalid UTF-8 sequences produces a warning', () => {
    const p = readProject([
      { path: 'spec/requirements.md', text: '# Requisiti\n', invalidEncoding: true },
    ]);
    expect(p.documents[0]!.warnings.map((w) => w.kind)).toEqual(['invalid-encoding']);
  });
});
