import type { FilesResponse } from '@visualspec/protocol';
import { MESSAGES } from '../i18n';
import { ALL_OVERVIEW } from '../navigation';
import { allNodes, documentOf, fileTree, filterNodes, nodeForPlace } from './file-tree';

const files: FilesResponse = {
  views: ['all', 'requirements', 'decisions'],
  collections: {
    requirements: { label: { it: 'Requisiti', en: 'Requirements' }, roles: ['requisito'] },
    decisions: { label: { it: 'Decisioni', en: 'Decisions' }, roles: ['registro', 'decisione'] },
  },
  roots: [''],
  warnings: [],
  relationTypes: [],
  layoutOrphans: 0,
  files: [
    {
      path: 'requirements.md',
      kind: 'requirements',
      role: 'requisito',
      title: 'Requisiti',
      view: 'requirements',
      warnings: [],
    },
    {
      path: 'adr/ADR-010-repo.md',
      kind: 'adr-file',
      role: 'registro',
      title: 'Repository',
      element: {
        id: 'ADR-010',
        header: 'ADR-010',
        title: 'Repository',
        status: 'accettato',
        view: 'ADR-010',
        line: 1,
      },
      view: 'ADR-010',
      warnings: [],
    },
    {
      path: 'adr/ADR-002-server.md',
      kind: 'adr-file',
      role: 'registro',
      title: 'Server',
      element: { id: 'ADR-002', header: 'ADR-002', title: 'Server', view: 'ADR-002', line: 1 },
      view: 'ADR-002',
      warnings: [
        {
          kind: 'titolo-mancante',
          params: { id: 'ADR-002' },
          path: 'adr/ADR-002-server.md',
          line: 3,
        },
      ],
    },
    {
      path: 'decisions.md',
      kind: 'decisions',
      role: 'registro',
      title: 'Decisioni',
      adrs: [{ id: 'ADR-020', header: 'ADR-020', title: 'Venti', view: 'ADR-020', line: 3 }],
      warnings: [],
    },
    { path: 'diagrams/flusso.mermaid', kind: 'diagram', warnings: [] },
  ],
};

describe("l'elenco dei file (Requisito 4)", () => {
  const tree = fileTree(files);

  it('mette in cima le viste, poi le cartelle e i file in ordine', () => {
    expect(tree.map((n) => n.key)).toEqual([
      'view:all',
      'view:requirements',
      'view:decisions',
      'dir:adr',
      'dir:diagrams',
      'file:decisions.md',
      'file:requirements.md',
    ]);
    expect(tree[3]!.children!.map((n) => n.data!.name)).toEqual(['ADR-002', 'ADR-010']);
  });

  it('mostra numero, titolo, stato e avvisi, e gli ADR di decisions.md sotto il file', () => {
    const [adr2, adr10] = tree[3]!.children!;
    expect(adr10!.data).toMatchObject({
      name: 'ADR-010',
      title: 'Repository',
      status: 'accettato',
    });
    expect(adr2!.data!.warnings).toBe(1);
    const decisions = tree.find((n) => n.key === 'file:decisions.md')!;
    expect(decisions.children!.map((n) => n.data!.place)).toEqual([
      { mode: 'graph', view: 'ADR-020', path: 'decisions.md' },
    ]);
    expect(tree[4]!.children![0]!.data).toMatchObject({
      diagram: true,
      place: { mode: 'document' },
    });
  });

  it("l'etichetta è il testo del filtro", () => {
    expect(tree[3]!.children![1]!.label).toBe('ADR-010 Repository ADR-010-repo.md');
  });

  it('trova la voce di un luogo e il documento di una vista', () => {
    expect(nodeForPlace(tree, { mode: 'graph', view: 'requirements' })!.key).toBe(
      'view:requirements',
    );
    expect(nodeForPlace(tree, { mode: 'graph', view: 'ADR-020', focus: 'ADR-020/D1' })!.key).toBe(
      'adr:decisions.md#ADR-020#0',
    );
    expect(nodeForPlace(tree, { mode: 'document', path: 'decisions.md' })!.key).toBe(
      'file:decisions.md',
    );
    expect(documentOf(tree, 'requirements')).toBe('requirements.md');
    expect(documentOf(tree, 'ADR-020')).toBe('decisions.md');
    expect(documentOf(tree, 'all')).toBeUndefined();
    expect([...allNodes(tree)]).toHaveLength(11);
  });

  it('dà chiavi diverse a un ADR duplicato, nello stesso file o in file diversi', () => {
    const adr = { id: 'ADR-003', header: 'ADR-003', title: 'Tre', view: 'ADR-003', line: 1 };
    const t = fileTree({
      views: [],
      collections: {},
      roots: [''],
      warnings: [],
      relationTypes: [],
      layoutOrphans: 0,
      files: [
        { path: 'decisions.md', kind: 'decisions', adrs: [adr, { ...adr, line: 9 }], warnings: [] },
        {
          path: 'adr/ADR-003-tre.md',
          kind: 'adr-file',
          element: adr,
          view: 'ADR-003',
          warnings: [],
        },
      ],
    });
    const keys = [...allNodes(t)].map((n) => n.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('tra i file di una vista sceglie quello del suo elemento: la proposta di una change, non una delta', () => {
    const change = {
      id: 'change:x',
      header: 'x',
      title: 'X',
      view: 'change:x',
      line: 1,
    };
    const t = fileTree({
      views: [],
      collections: {},
      roots: [''],
      warnings: [],
      relationTypes: [],
      layoutOrphans: 0,
      files: [
        {
          path: 'openspec/changes/x/specs/auth/spec.md',
          kind: 'document',
          view: 'change:x',
          warnings: [],
        },
        {
          path: 'openspec/changes/x/proposal.md',
          kind: 'document',
          element: change,
          view: 'change:x',
          warnings: [],
        },
      ],
    });
    expect(nodeForPlace(t, { mode: 'graph', view: 'change:x' })!.key).toBe(
      'file:openspec/changes/x/proposal.md',
    );
    expect(documentOf(t, 'change:x')).toBe('openspec/changes/x/proposal.md');
  });

  it("la vista d'insieme in cima contiene tutto", () => {
    expect(tree[0]!.data!.place).toEqual({ mode: 'graph', view: 'all', overview: ALL_OVERVIEW });
  });

  it("l'ultima vista in cima separa le viste dai file; ogni voce ha l'icona della sua categoria", () => {
    expect(tree.map((n) => n.styleClass ?? '')).toEqual(['', '', 'vs-last-view', '', '', '', '']);
    const category = (key: string) =>
      [...allNodes(tree)].find((n) => n.key === key)!.data!.category ?? null;
    expect(tree.slice(0, 3).map((n) => n.data!.category)).toEqual([
      'overview',
      'requirements',
      'decisions',
    ]);
    expect(category('file:requirements.md')).toBe('requirements');
    expect(category('file:adr/ADR-010-repo.md')).toBe('decisions');
    expect(category('file:decisions.md')).toBe('decisions');
    expect(category('adr:decisions.md#ADR-020#0')).toBe('decisions');
    expect(category('file:diagrams/flusso.mermaid')).toBe('diagram');
    expect(category('dir:adr')).toBeNull();
  });

  it('i nomi delle viste seguono la lingua (Requisito 18), quelli delle raccolte dal loro formato', () => {
    const en = fileTree(files, MESSAGES.en.views, 'en');
    expect(en.slice(0, 3).map((n) => n.label)).toEqual(['Overview', 'Requirements', 'Decisions']);
  });

  it('il filtro tiene le voci che contengono il testo, con i loro antenati aperti e i loro discendenti', () => {
    expect(filterNodes(tree, '  ')).toBe(tree);
    const keys = (nodes: ReturnType<typeof filterNodes>) => [...allNodes(nodes)].map((n) => n.key);
    expect(keys(filterNodes(tree, 'repository'))).toEqual(['dir:adr', 'file:adr/ADR-010-repo.md']);
    expect(filterNodes(tree, 'repository')[0]!.expanded).toBe(true);
    // Una voce che corrisponde porta con sé i suoi figli.
    expect(keys(filterNodes(tree, 'DECISIONS.MD'))).toEqual([
      'file:decisions.md',
      'adr:decisions.md#ADR-020#0',
    ]);
    expect(filterNodes(tree, 'nessuna voce')).toEqual([]);
  });

  it('toglie la cartella delle specifiche dai percorsi', () => {
    const t = fileTree({
      ...files,
      roots: ['spec'],
      files: [{ path: 'spec/adr/a.md', kind: 'markdown', warnings: [] }],
    });
    expect(t[3]!.key).toBe('dir:adr');
    expect(t[3]!.label).toBe('adr');
  });

  it('con più radici, ciascuna è una cartella in cima (ADR-012 D3)', () => {
    const t = fileTree({
      ...files,
      roots: ['spec', 'openspec'],
      files: [
        { path: 'spec/adr/a.md', kind: 'markdown', warnings: [] },
        { path: 'openspec/specs/auth/spec.md', kind: 'document', role: 'gruppo', warnings: [] },
      ],
    });
    expect(t.slice(3).map((n) => n.key)).toEqual(['dir:openspec', 'dir:spec']);
    expect(t[3]!.children![0]!.key).toBe('dir:openspec/specs');
  });
});
