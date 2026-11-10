import type { FilesResponse } from '@visualspec/protocol';
import { ALL_OVERVIEW } from '../navigation';
import { allNodes, documentOf, fileTree, nodeForPlace } from './file-tree';

const files: FilesResponse = {
  views: ['requirements', 'all'],
  warnings: [],
  files: [
    {
      path: 'requirements.md',
      kind: 'requirements',
      title: 'Requisiti',
      view: 'requirements',
      warnings: [],
    },
    {
      path: 'adr/ADR-010-repo.md',
      kind: 'adr-file',
      title: 'Repository',
      element: {
        id: 'ADR-010',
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
      title: 'Server',
      element: { id: 'ADR-002', title: 'Server', view: 'ADR-002', line: 1 },
      view: 'ADR-002',
      warnings: [{ kind: 'x', message: 'm', path: 'adr/ADR-002-server.md', line: 3 }],
    },
    {
      path: 'decisions.md',
      kind: 'decisions',
      title: 'Decisioni',
      adrs: [{ id: 'ADR-020', title: 'Venti', view: 'ADR-020', line: 3 }],
      warnings: [],
    },
    { path: 'diagrams/flusso.mermaid', kind: 'diagram', warnings: [] },
  ],
};

describe("l'elenco dei file (Requisito 4)", () => {
  const tree = fileTree(files);

  it('mette in cima le viste, poi le cartelle e i file in ordine', () => {
    expect(tree.map((n) => n.key)).toEqual([
      'view:requirements',
      'view:all',
      'dir:adr',
      'dir:diagrams',
      'file:decisions.md',
      'file:requirements.md',
    ]);
    expect(tree[2]!.children!.map((n) => n.data!.name)).toEqual(['ADR-002', 'ADR-010']);
  });

  it('mostra numero, titolo, stato e avvisi, e gli ADR di decisions.md sotto il file', () => {
    const [adr2, adr10] = tree[2]!.children!;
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
    expect(tree[3]!.children![0]!.data).toMatchObject({
      diagram: true,
      place: { mode: 'document' },
    });
  });

  it("l'etichetta è il testo del filtro", () => {
    expect(tree[2]!.children![1]!.label).toBe('ADR-010 Repository ADR-010-repo.md');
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
    expect([...allNodes(tree)]).toHaveLength(10);
  });

  it('dà chiavi diverse a un ADR duplicato, nello stesso file o in file diversi', () => {
    const adr = { id: 'ADR-003', title: 'Tre', view: 'ADR-003', line: 1 };
    const t = fileTree({
      views: [],
      warnings: [],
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

  it("la vista d'insieme in cima contiene tutto", () => {
    expect(tree[1]!.data!.place).toEqual({ mode: 'graph', view: 'all', overview: ALL_OVERVIEW });
  });

  it('toglie la cartella delle specifiche dai percorsi', () => {
    const t = fileTree(
      { ...files, files: [{ path: 'spec/adr/a.md', kind: 'markdown', warnings: [] }] },
      'spec',
    );
    expect(t[2]!.key).toBe('dir:adr');
  });
});
