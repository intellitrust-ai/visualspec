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

// The generic pipeline steps with a minimal fake adapter (ADR-015 D6). The "note" format: every file
// `note/<group>.md` is a group (the level-1 heading) with its notes (the level-2 headings); a note is cited as
// `n:<name>`, and the `Segue` attribute links two notes.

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
  detect: (input) => (input.paths.some((p) => p.startsWith('note/')) ? 'certain' : undefined),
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

describe('the pipeline with a fake adapter (ADR-015 D6)', () => {
  it('reads the claimed files with the adapter and the others as markdown documents', () => {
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

  it('resolves relations with the type the adapter gives', () => {
    // Biglietto's link to itself does not create a relation (format-archcentric.md, section 6.2).
    expect(project.relations.map((r) => `${r.from}>${r.type}>${r.to} ${r.kind}`)).toEqual([
      'n:partenza>segue>n:biglietto typed',
      'n:partenza>citation>n:arrivo citation',
    ]);
    expect(project.warnings).toEqual([]);
  });

  it('projects the container views, without views declared by the adapter (ADR-012 D5)', () => {
    // The folder with the elements, and every document with a single main element opens its element's view.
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

  it('shows an external element on its container when the description asks for it, merging the links (ADR-012 D5)', () => {
    // A format where, in the views with an internal group, every external note is shown on its group.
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
      // The relations are written in the view's own document: the group opens its own.
      ['g:viaggio', true, 'g:viaggio'],
    ]);
    expect(v.links.map((l) => [l.key, l.count])).toEqual([
      ['g:zaino>containment>n:borraccia', 1],
      ['n:borraccia>segue>g:viaggio', 2],
    ]);
  });

  it('lists the folders with a view and the files, with the main element, the type and the view', () => {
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

  it('gives no graph view to a document whose content the format does not read (ADR-012 D5)', () => {
    // A group that is a folder: its files open its view, except the one the format leaves as text.
    const folders: FormatAdapter = {
      ...notes,
      claim: (relative) =>
        /^note\/borsa\/[a-z]+\.md$/.test(relative) ? { kind: 'requirement-file' } : undefined,
      read(file, p, warnings) {
        if (file.path.endsWith('/vecchio.md'))
          return { path: file.path, kind: file.kind, elements: [], textOnly: true };
        const d = notes.read(file, p, warnings);
        if (!file.path.endsWith('/indice.md')) return { ...d, elements: [] };
        return { ...d, elements: d.elements.map((e) => ({ ...e, folder: 'spec/note/borsa' })) };
      },
    };
    const p = resolveProject(
      readProject(
        [
          { path: 'spec/note/borsa/indice.md', text: '# Borsa\n' },
          { path: 'spec/note/borsa/compiti.md', text: '- [ ] Fare\n' },
          { path: 'spec/note/borsa/vecchio.md', text: '# Vecchio\n' },
        ],
        folders,
      ),
    );
    const opens = (path: string) => {
      const f = fileList(p).files.find((x) => x.path === path)!;
      return [f.view, f.document];
    };
    expect(opens('spec/note/borsa/compiti.md')).toEqual(['g:indice', true]);
    expect(opens('spec/note/borsa/vecchio.md')).toEqual([undefined, true]);
  });

  it('gives a document with only parts of a container its own view unless it holds all of them (ADR-012 D5)', () => {
    // Notes are parts of their group; `note/<group>.<x>.md` holds only parts of `<group>`.
    const parts: FormatAdapter = {
      ...notes,
      describe: (language) => {
        const d = notes.describe(language);
        return {
          ...d,
          types: d.types.map((t) =>
            t.id === 'gruppo' ? { ...t, contains: [{ type: 'nota', bond: 'part' }] } : t,
          ),
        };
      },
      claim: (relative) =>
        /^note\/[a-z.]+\.md$/.test(relative) ? { kind: 'requirement-file' } : undefined,
      read(file, p, warnings) {
        const d = notes.read(file, p, warnings);
        const name = file.path.split('/').pop()!.slice(0, -3);
        if (!name.includes('.')) return d;
        const parent = `g:${name.split('.')[0]}`;
        return { ...d, elements: d.elements.map((e) => ({ ...e, parent })) };
      },
    };
    const opens = (texts: { path: string; text: string }[], path: string) => {
      const f = fileList(resolveProject(readProject(texts, parts))).files.find(
        (x) => x.path === path,
      )!;
      return [f.view, f.document];
    };
    const group = { path: 'spec/note/viaggio.md', text: '# Viaggio\n' };
    const first = { path: 'spec/note/viaggio.a.md', text: '## Partenza\n' };
    const second = { path: 'spec/note/viaggio.b.md', text: '## Arrivo\n' };
    // All the parts of a group without relations: its view would be the group's, so it is a text.
    expect(opens([group, first], first.path)).toEqual(['g:viaggio', true]);
    // The parts split across two documents: each keeps its own view.
    expect(opens([group, first, second], first.path)).toEqual(['doc:note/viaggio.a.md', undefined]);
    expect(opens([group, first, second], second.path)).toEqual([
      'doc:note/viaggio.b.md',
      undefined,
    ]);
  });

  it("searches with the adapter's identifiers and gives the detail with the container", () => {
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

  it('marks in the HTML the references the adapter recognises, in markdown documents too', () => {
    const html = renderDocument(project, 'spec/leggimi.md', files[2]!.text)!.html;
    expect(html).toContain('data-ref="n:partenza"');
    const link = renderDocument(project, 'spec/note/acquisti.md', files[1]!.text)!.html;
    expect(link).toContain('data-ref="n:biglietto"');
    expect(renderDocument(project, 'spec/schema.mermaid', '')).toBeUndefined();
  });

  it('keeps the warnings found before an unexpected adapter error', () => {
    const broken: FormatAdapter = {
      ...notes,
      read(file, _p, warnings) {
        warnings.push({
          kind: 'unrecognised-title',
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
      ['unrecognised-title', 2],
      ['internal-error', 1],
    ]);
  });

  it('does not fall back to the default format for content that does not come from readProject', () => {
    const read = readProject(files, notes);
    expect(() => resolveProject({ ...read })).toThrow(/adapter/);
  });
});
