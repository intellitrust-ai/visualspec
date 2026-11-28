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

describe('documento in HTML (Requisito 4.3; ADR-006 D1 e D2)', () => {
  it('marca i riferimenti, link e identificatori nel testo, ma non il codice né i titoli', () => {
    const { html } = doc('spec/requirements.md');
    expect(refs(html)).toEqual(['ADR-001', 'Req-9', 'ADR-001/D2', 'ADR-001/D1']);
    expect(html).toContain('<a href="./adr/ADR-001-token.md" class="vs-ref" data-ref="ADR-001">');
    expect(html).toContain('<a href="#" class="vs-ref vs-unresolved" data-ref="Req-9">Req-9</a>');
    expect(html).toContain('<code>Req-2</code>');
    // Un identificatore che continua sulla riga successiva è un unico riferimento, come nella lettura.
    expect(html).toContain('data-ref="ADR-001/D1">ADR-001\nD1</a>');
  });

  it('un riferimento che attraversa la formattazione o un a capo forzato è uno solo, come nella lettura', () => {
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

    // `Req-1.*` resta scritto com'è: i due `*` non diventano enfasi.
    const plan = renderDocument(p, files[1]!.path, files[1]!.text!)!.html;
    expect(plan).toContain('data-ref="Req-1">Req-1.*</a>, <a');
    expect(plan).toContain('data-ref="Req-2">Req-2.*</a> e <em>poi</em> altro');
  });

  it("dell'HTML scritto nei documenti passano solo i tag ammessi; i link esterni si aprono in un'altra scheda", () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<b>ammesso</b>, &lt;span&gt;non ammesso&lt;/span&gt;');
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">',
    );
  });

  it('i link agli altri file del progetto portano alla loro vista documento', () => {
    expect(doc('spec/requirements.md').html).toContain(
      '<a href="./model.md#viste" data-path="spec/model.md">',
    );
  });

  it('marca il titolo che apre ogni elemento, per passare dalla vista grafica al documento', () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<h2 data-element="Req-1" data-line="3">');
    expect(html).toContain('<h2 data-element="Req-1.1" data-line="11">');
    expect(doc('spec/adr/ADR-001-token.md').html).toContain(
      '<h3 data-element="ADR-001/D2" data-line="14">',
    );
  });

  it('segna la riga dei blocchi di primo livello, per arrivare nel documento da un avviso', () => {
    const { html } = doc('spec/requirements.md');
    expect(html).toContain('<h1 data-line="1">Requisiti</h1>');
    expect(html).toContain('<ul data-line="4">\n<li><strong>');
    expect(html).toContain('<p data-line="7">Vedi');
    // Anche i blocchi senza contenuto annidato: il codice e le linee orizzontali.
    const model = doc('spec/model.md').html;
    expect(model).toContain('<pre><code data-line="5" class="language-ts">');
    expect(model).toContain('<hr data-line="9" />');
    // Nel pannello di dettaglio le righe non servono.
    expect(elementDetail(project, 'Req-1', text('spec/requirements.md'))!.html).not.toContain(
      'data-line',
    );
  });

  it("`Dn` indica una decisione dell'ADR che contiene il testo, anche in decisions.md", () => {
    expect(refs(doc('spec/decisions.md').html)).toEqual(['ADR-002/D1', 'ADR-003/D1']);
    expect(refs(doc('spec/adr/ADR-001-token.md').html)).toEqual(['ADR-001/D2', 'Req-1', 'Req-1.1']);
  });

  it('i blocchi di diagramma sono segnaposto numerati come in findDiagramBlocks', () => {
    const d = doc('spec/adr/ADR-001-token.md');
    const blocks = findDiagramBlocks(text('spec/adr/ADR-001-token.md'));
    expect(d.diagrams).toEqual(blocks.map(({ index, code }) => ({ index, code })));
    expect(d.html).toContain(
      '<div class="vs-diagram" data-diagram="0" data-line="9"><pre><code>graph LR',
    );
    expect(d.html).toContain('<div class="vs-diagram" data-diagram="1" data-line="17">');
  });

  it('solo i documenti markdown del progetto si rendono', () => {
    expect(renderDocument(project, 'spec/model/dominio.mermaid', '')).toBeUndefined();
    expect(renderDocument(project, 'spec/altro.md', '')).toBeUndefined();
    expect(doc('spec/model.md').html).toContain('data-ref="PLAN-7"');
  });

  it('risolve i link relativi senza uscire dal progetto', () => {
    expect(relativeFile('spec/adr/ADR-001.md', '../model.md#x')).toBe('spec/model.md');
    expect(relativeFile('spec/adr/ADR-001.md', './d%20e.md')).toBe('spec/adr/d e.md');
    expect(relativeFile('spec/a.md', '../../etc/passwd')).toBeUndefined();
    expect(relativeFile('spec/a.md', 'https://example.com')).toBeUndefined();
    expect(relativeFile('spec/a.md', '#ancora')).toBeUndefined();
  });
});

describe('i documenti di spec/', () => {
  const spec = projectFiles(repoRoot).filter((f) => f.path.startsWith('spec/'));
  const resolved = resolveProject(readProject(spec));

  it('ogni riferimento letto è cliccabile nella vista documento (ADR-006 D1)', () => {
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

describe('dettaglio di un elemento (Requisito 10)', () => {
  it('attributi in HTML, testo senza titolo né attributi, relazioni e riferimenti non risolti', () => {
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
    expect(d.warnings.map((w) => w.kind)).toEqual(['riferimento-non-risolto']);
  });

  it('una decisione: il suo ADR, i diagrammi numerati come nel documento', () => {
    const d = elementDetail(project, 'ADR-001/D2', text('spec/adr/ADR-001-token.md'))!;
    expect([d.parent, d.parts, d.children]).toEqual(['ADR-001', undefined, undefined]);
    expect(d.view).toBe('ADR-001');
    expect(d.diagrams.map((x) => x.index)).toEqual([1]);
    expect(d.html).toContain('data-diagram="1"');
    expect(d.attributes.map((a) => a.name)).toEqual(['Soddisfa']);
  });

  it('una decisione scritta come voce di elenco: il contenuto della voce, senza il numero', () => {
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

  it('un ADR: decisioni, sezioni e stato', () => {
    const d = elementDetail(project, 'ADR-001', text('spec/adr/ADR-001-token.md'))!;
    expect(d.parts).toEqual(['ADR-001/D1', 'ADR-001/D2']);
    expect(d.sections?.map((s) => s.type)).toEqual(['decisioni']);
    expect(d.status).toBe('accepted');
  });

  it('un elemento che non esiste non ha dettaglio', () => {
    expect(elementDetail(project, 'Req-99', '')).toBeUndefined();
  });
});

describe('elenco dei file (Requisito 4)', () => {
  const list = fileList(project);
  const entry = (path: string) => list.files.find((f) => f.path === path)!;

  it('i tipi di relazione del progetto, per il filtro: prima i noti, senza le citazioni', () => {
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

  it('le cartelle con una vista; i file con titolo, stato e vista (ADR-012 D5)', () => {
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
    // Un documento con un solo elemento principale (Req-1 con i suoi figli) apre la vista dell'elemento.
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

  it('sotto un documento con più elementi principali, come decisions.md, i suoi elementi con la loro vista', () => {
    expect(entry('spec/decisions.md').view).toBe('doc:decisions.md');
    expect(entry('spec/decisions.md').entries?.map((a) => [a.id, a.view, a.line])).toEqual([
      ['ADR-002', 'ADR-002', 3],
      ['ADR-003', 'ADR-003', 8],
    ]);
  });

  it('gli avvisi stanno sul file a cui si riferiscono', () => {
    expect(entry('spec/requirements.md').warnings.map((w) => w.kind)).toEqual([
      'riferimento-non-risolto',
    ]);
    expect(entry('spec/model.md').warnings).toEqual([]);
  });
});

describe('codifica (ADR-006 D4)', () => {
  it('un file con sequenze UTF-8 non valide produce un avviso', () => {
    const p = readProject([
      { path: 'spec/requirements.md', text: '# Requisiti\n', invalidEncoding: true },
    ]);
    expect(p.documents[0]!.warnings.map((w) => w.kind)).toEqual(['codifica-non-valida']);
  });
});
