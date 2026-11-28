import { describe, expect, it } from 'vitest';
import {
  allWarnings,
  elementDetail,
  fileList,
  projectView,
  readProject,
  renderDocument,
  resolveProject,
  search,
  viewIds,
  type Element,
} from '../src';
import type { FormatAdapter } from '../src/formats/adapter';
import { attributeBlock, citations } from '../src/kit/attributes';
import type { LineScanner } from '../src/kit/inline';
import { CITATION_KIND } from '../src/model/types';

// I passi generici della pipeline con un adattatore finto e minimo (ADR-015 D6). Il formato "note": ogni file
// `note/<group>.md` è un gruppo (il titolo di livello 1) con le sue note (i titoli di livello 2); una nota si cita
// come `n:<nome>`, e l'attributo `Segue` lega due note.

const NOTE = /\bn:([a-z]+)\b/g;

const scanner: LineScanner = {
  identifiers: (text) =>
    [...text.matchAll(NOTE)].map((m) => ({
      index: m.index,
      length: m[0].length,
      target: `n:${m[1]}`,
      subtree: false,
    })),
  link: (href) => (href.startsWith('#') ? `n:${href.slice(1)}` : undefined),
};

const notes: FormatAdapter = {
  id: 'note',
  name: 'Note',
  root: (specRoot) => specRoot,
  describe: () => ({
    name: 'Note',
    types: [
      {
        id: 'gruppo',
        label: 'gruppo',
        plural: 'gruppi',
        contains: [{ type: 'nota', bond: 'autonomous' }],
        accent: 'violet',
      },
      { id: 'nota', label: 'nota', plural: 'note', accent: 'blue' },
    ],
    relationTypes: [{ id: 'segue', label: 'Segue', accent: 'teal' }],
    otherRelation: { accent: 'gray' },
    statuses: [],
    attributes: [],
    warnings: {},
  }),
  detect: (input) => (input.paths.some((p) => p.startsWith('note/')) ? 'certo' : undefined),
  claim: (relative) =>
    /^note\/[a-z]+\.md$/.test(relative) ? { kind: 'requirement-file' } : undefined,
  read(file, p) {
    const elements: Element[] = [];
    const group = p.headings.find((h) => h.level === 1);
    const groupId = `g:${file.path.split('/').pop()!.slice(0, -3)}`;
    const base = (h: (typeof p.headings)[number], end: number) => ({
      title: h.text,
      path: file.path,
      line: h.line + 1,
      lineStart: h.line,
      lineEnd: end,
      text: '',
    });
    if (group) {
      elements.push({
        id: groupId,
        type: 'gruppo',
        header: group.text,
        ...base(group, p.lineCount),
        attributes: [],
        references: [],
      });
    }
    const sections = p.headings.filter((h) => h.level === 2);
    sections.forEach((h, i) => {
      const end = sections[i + 1]?.line ?? p.lineCount;
      const block = attributeBlock(p, h, scanner);
      elements.push({
        id: `n:${h.text.toLowerCase()}`,
        type: 'nota',
        header: h.text,
        ...base(h, end),
        attributes: block.attributes,
        references: citations(p, h.line, end, scanner, block.lines),
        ...(group ? { parent: groupId } : {}),
      });
    });
    return { path: file.path, kind: file.kind, elements };
  },
  link(documents) {
    const elements = new Map<string, Element>();
    for (const d of documents)
      for (const e of d.elements) if (!elements.has(e.id)) elements.set(e.id, e);
    return { elements, warnings: [] };
  },
  references: () => ({ at: () => scanner }),
  identifiers: (text) => scanner.identifiers(text).map((m) => m.target),
  relation: (attribute) =>
    attribute === 'Segue'
      ? { kind: { kind: 'typed', type: 'segue' }, subtrees: true }
      : { kind: CITATION_KIND, subtrees: false },
  resolve: () => ({ statuses: new Map() }),
};

const files = [
  {
    path: 'spec/note/viaggio.md',
    text: '# Viaggio\n\n## Partenza\n- **Segue:** n:biglietto\n\nVedi n:arrivo.\n\n## Arrivo\n',
  },
  {
    path: 'spec/note/acquisti.md',
    text: '# Acquisti\n\n## Biglietto\n\nCompra il [biglietto](#biglietto).\n',
  },
  { path: 'spec/leggimi.md', text: '# Leggimi\n\nParte da n:partenza.\n' },
  { path: 'spec/schema.mermaid', text: 'flowchart LR\n' },
];
const project = resolveProject(readProject(files, notes));

describe('la pipeline con un adattatore finto (ADR-015 D6)', () => {
  it('legge i file rivendicati con l’adattatore e gli altri come documenti markdown', () => {
    expect(project.content.files.map((f) => [f.path, f.kind])).toEqual([
      ['spec/leggimi.md', 'markdown'],
      ['spec/note/acquisti.md', 'requirement-file'],
      ['spec/note/viaggio.md', 'requirement-file'],
      ['spec/schema.mermaid', 'diagram'],
    ]);
    expect([...project.elements.keys()]).toEqual([
      'g:acquisti',
      'n:biglietto',
      'g:viaggio',
      'n:partenza',
      'n:arrivo',
    ]);
    expect(project.children.get('g:viaggio')).toEqual(['n:partenza', 'n:arrivo']);
  });

  it('risolve le relazioni con il tipo che dà l’adattatore', () => {
    // Il link di Biglietto a se stesso non crea una relazione (format-archcentric.md, sezione 6.2).
    expect(project.relations.map((r) => `${r.from}>${r.type}>${r.to} ${r.kind}`)).toEqual([
      'n:partenza>segue>n:biglietto typed',
      'n:partenza>citation>n:arrivo citation',
    ]);
    expect(project.warnings).toEqual([]);
  });

  it('proietta le viste dei contenitori, senza viste dichiarate dall’adattatore (ADR-012 D5)', () => {
    // La cartella con gli elementi, e ogni documento con un solo elemento principale apre la vista del suo elemento.
    expect(viewIds(project)).toEqual(['all', 'dir:note', 'g:acquisti', 'g:viaggio']);
    expect(projectView(project, 'dir:note')!.nodes.map((n) => n.id)).toEqual([
      'g:acquisti',
      'n:biglietto',
      'g:viaggio',
      'n:partenza',
      'n:arrivo',
    ]);
    const v = projectView(project, 'g:viaggio', { citations: true })!;
    expect(v.nodes.map((n) => [n.id, n.type, n.header, n.external])).toEqual([
      ['g:viaggio', 'gruppo', 'Viaggio', false],
      ['n:partenza', 'nota', 'Partenza', false],
      ['n:arrivo', 'nota', 'Arrivo', false],
      ['n:biglietto', 'nota', 'Biglietto', true],
    ]);
    expect(v.links.map((l) => l.key)).toEqual([
      'g:viaggio>containment>n:partenza',
      'g:viaggio>containment>n:arrivo',
      'n:partenza>segue>n:biglietto',
      'n:partenza>citation>n:arrivo',
    ]);
    expect(v.nodes.find((n) => n.id === 'n:biglietto')!.view).toBe('g:acquisti');
    expect(projectView(project, 'nessuna')).toBeUndefined();
  });

  it('mostra un elemento esterno sul suo contenitore quando la descrizione lo chiede, unendo i collegamenti (ADR-012 D5)', () => {
    // Un formato in cui, nelle viste con un gruppo interno, ogni nota esterna si mostra sul suo gruppo.
    const grouped: FormatAdapter = {
      ...notes,
      describe: (language) => {
        const d = notes.describe(language);
        return {
          ...d,
          types: d.types.map((t) => (t.id === 'gruppo' ? { ...t, gathers: ['nota'] } : t)),
        };
      },
    };
    const more = [
      ...files,
      {
        path: 'spec/note/zaino.md',
        text: '# Zaino\n\n## Borraccia\n- **Segue:** n:partenza, n:arrivo\n',
      },
    ];
    const p = resolveProject(readProject(more, grouped));
    const v = projectView(p, 'g:zaino')!;
    expect(v.nodes.map((n) => [n.id, n.external, n.view])).toEqual([
      ['g:zaino', false, 'g:zaino'],
      ['n:borraccia', false, 'g:zaino'],
      // Le relazioni sono scritte nel documento della vista stessa: il gruppo apre la sua.
      ['g:viaggio', true, 'g:viaggio'],
    ]);
    expect(v.links.map((l) => [l.key, l.count])).toEqual([
      ['g:zaino>containment>n:borraccia', 1],
      ['n:borraccia>segue>g:viaggio', 2],
    ]);
  });

  it('elenca le cartelle con una vista e i file, con l’elemento principale, il tipo e la vista', () => {
    const list = fileList(project);
    expect(list.folders).toEqual([{ path: 'spec/note', view: 'dir:note' }]);
    expect(list.relationTypes).toEqual([{ type: 'segue' }]);
    expect(list.files.map((f) => [f.path, f.type, f.element?.header, f.view, f.title])).toEqual([
      ['spec/leggimi.md', undefined, undefined, undefined, 'Leggimi'],
      ['spec/note/acquisti.md', 'gruppo', 'Acquisti', 'g:acquisti', 'Acquisti'],
      ['spec/note/viaggio.md', 'gruppo', 'Viaggio', 'g:viaggio', 'Viaggio'],
      ['spec/schema.mermaid', undefined, undefined, undefined, undefined],
    ]);
  });

  it('cerca con gli identificatori dell’adattatore e dà il dettaglio con il contenitore', () => {
    expect(search(project, 'n:arrivo').map((r) => [r.id, r.field])).toEqual([['n:arrivo', 'id']]);
    const d = elementDetail(project, 'n:partenza', files[0]!.text)!;
    expect([d.parent, d.type, d.outgoing.map((r) => r.element.id)]).toEqual([
      'g:viaggio',
      'nota',
      ['n:biglietto', 'n:arrivo'],
    ]);
    expect(elementDetail(project, 'g:viaggio', files[0]!.text)!.children).toEqual([
      'n:partenza',
      'n:arrivo',
    ]);
  });

  it('marca nell’HTML i riferimenti che l’adattatore riconosce, anche nei documenti markdown', () => {
    const html = renderDocument(project, 'spec/leggimi.md', files[2]!.text)!.html;
    expect(html).toContain('data-ref="n:partenza"');
    const link = renderDocument(project, 'spec/note/acquisti.md', files[1]!.text)!.html;
    expect(link).toContain('data-ref="n:biglietto"');
    expect(renderDocument(project, 'spec/schema.mermaid', '')).toBeUndefined();
  });

  it('tiene gli avvisi trovati prima di un errore imprevisto dell’adattatore', () => {
    const broken: FormatAdapter = {
      ...notes,
      read(file, _p, warnings) {
        warnings.push({
          kind: 'titolo-non-riconosciuto',
          format: true,
          params: { heading: 'Nota', expected: 'requirement' },
          path: file.path,
          line: 2,
        });
        throw new Error('rotto');
      },
    };
    const read = readProject([{ path: 'spec/note/viaggio.md', text: '# Viaggio\n' }], broken);
    expect(allWarnings(read).map((w) => [w.kind, w.line])).toEqual([
      ['titolo-non-riconosciuto', 2],
      ['errore-interno', 1],
    ]);
  });

  it('non ripiega sul formato predefinito per un contenuto che non viene da readProject', () => {
    const read = readProject(files, notes);
    expect(() => resolveProject({ ...read })).toThrow(/adattatore/);
  });
});
