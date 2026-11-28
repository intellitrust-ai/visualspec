import type { FilesResponse } from '@visualspec/protocol';
import { MESSAGES } from '../i18n';
import { ALL_OVERVIEW } from '../navigation';
import { allNodes, documentOf, fileTree, filterNodes, nodeForPlace } from './file-tree';

const files: FilesResponse = {
  root: '',
  folders: [{ path: 'adr', view: 'dir:adr' }],
  warnings: [],
  relationTypes: [],
  layoutOrphans: 0,
  files: [
    {
      path: 'requirements.md',
      kind: 'document',
      type: 'requirement',
      title: 'Requisiti',
      view: 'doc:requirements.md',
      entries: [
        {
          id: 'Req-1',
          type: 'requirement',
          header: 'Req-1',
          title: 'Uno',
          view: 'Req-1',
          line: 3,
        },
      ],
      warnings: [],
    },
    {
      path: 'adr/ADR-010-repo.md',
      kind: 'document',
      type: 'adr',
      title: 'Repository',
      element: {
        id: 'ADR-010',
        type: 'adr',
        header: 'ADR-010',
        title: 'Repository',
        status: 'accepted',
        view: 'ADR-010',
        line: 1,
      },
      view: 'ADR-010',
      warnings: [],
    },
    {
      path: 'adr/ADR-002-server.md',
      kind: 'document',
      type: 'adr',
      title: 'Server',
      element: {
        id: 'ADR-002',
        type: 'adr',
        header: 'ADR-002',
        title: 'Server',
        view: 'ADR-002',
        line: 1,
      },
      view: 'ADR-002',
      warnings: [
        {
          kind: 'titolo-mancante',
          format: true,
          params: { id: 'ADR-002' },
          path: 'adr/ADR-002-server.md',
          line: 3,
        },
      ],
    },
    {
      path: 'decisions.md',
      kind: 'document',
      type: 'adr',
      title: 'Decisioni',
      view: 'doc:decisions.md',
      entries: [
        { id: 'ADR-020', type: 'adr', header: 'ADR-020', title: 'Venti', view: 'ADR-020', line: 3 },
      ],
      warnings: [],
    },
    { path: 'diagrams/flusso.mermaid', kind: 'diagram', warnings: [] },
  ],
};

/** Un progetto OpenSpec: una cartella con elementi e una change, che è una cartella. */
const openspec: FilesResponse = {
  root: 'openspec',
  folders: [
    { path: 'openspec/changes', view: 'dir:changes' },
    {
      path: 'openspec/changes/x',
      view: 'change:x',
      element: {
        id: 'change:x',
        type: 'change',
        header: 'x',
        title: 'Una change',
        status: 'proposed',
        view: 'change:x',
        line: 1,
      },
    },
  ],
  warnings: [],
  relationTypes: [],
  layoutOrphans: 0,
  files: [
    {
      path: 'openspec/changes/x/specs/auth/spec.md',
      kind: 'document',
      type: 'change',
      view: 'doc:changes/x/specs/auth/spec.md',
      warnings: [],
    },
    {
      path: 'openspec/changes/x/proposal.md',
      kind: 'document',
      type: 'change',
      element: {
        id: 'change:x',
        type: 'change',
        header: 'x',
        title: 'Una change',
        view: 'change:x',
        line: 1,
      },
      view: 'change:x',
      warnings: [],
    },
    {
      path: 'openspec/changes/x/tasks.md',
      kind: 'document',
      type: 'change',
      view: 'change:x',
      document: true,
      warnings: [],
    },
  ],
};

describe("l'elenco dei file (Requisito 4; ADR-012 D5)", () => {
  const tree = fileTree(files);
  const node = (key: string) => [...allNodes(tree)].find((n) => n.key === key)!;

  it("mette in cima la vista d'insieme, poi le cartelle e i file in ordine", () => {
    expect(tree.map((n) => n.key)).toEqual([
      'view:all',
      'dir:adr',
      'dir:diagrams',
      'file:decisions.md',
      'file:requirements.md',
    ]);
    expect(tree[1]!.children!.map((n) => n.data!.name)).toEqual(['ADR-002', 'ADR-010']);
  });

  it('una cartella con elementi apre la sua vista; una senza elementi non apre niente', () => {
    expect(node('dir:adr').data.place).toEqual({ mode: 'graph', view: 'dir:adr' });
    expect(node('dir:adr').selectable).toBe(true);
    expect(node('dir:diagrams').data.place).toBeUndefined();
    expect(node('dir:diagrams').selectable).toBe(false);
  });

  it('mostra numero, titolo, stato e avvisi, e gli elementi di un documento che ne ha più di uno sotto il documento', () => {
    const [adr2, adr10] = tree[1]!.children!;
    expect(adr10!.data).toMatchObject({
      name: 'ADR-010',
      title: 'Repository',
      status: 'accepted',
    });
    expect(adr2!.data!.warnings).toBe(1);
    const decisions = node('file:decisions.md');
    expect(decisions.data.place).toEqual({
      mode: 'graph',
      view: 'doc:decisions.md',
      path: 'decisions.md',
    });
    expect(decisions.children!.map((n) => n.data!.place)).toEqual([
      { mode: 'graph', view: 'ADR-020', path: 'decisions.md' },
    ]);
    expect(node('dir:diagrams').children![0]!.data).toMatchObject({
      diagram: true,
      place: { mode: 'document' },
    });
  });

  it("l'etichetta è il testo del filtro", () => {
    expect(tree[1]!.children![1]!.label).toBe('ADR-010 Repository ADR-010-repo.md');
  });

  it('trova la voce di un luogo e il documento di una vista', () => {
    expect(nodeForPlace(tree, { mode: 'graph', view: 'dir:adr' })!.key).toBe('dir:adr');
    expect(nodeForPlace(tree, { mode: 'graph', view: 'ADR-020', focus: 'ADR-020/D1' })!.key).toBe(
      'entry:decisions.md#ADR-020#0',
    );
    expect(nodeForPlace(tree, { mode: 'document', path: 'decisions.md' })!.key).toBe(
      'file:decisions.md',
    );
    expect(documentOf(tree, 'doc:requirements.md')).toBe('requirements.md');
    expect(documentOf(tree, 'ADR-020')).toBe('decisions.md');
    expect(documentOf(tree, 'all')).toBeUndefined();
    expect(documentOf(tree, 'dir:adr')).toBeUndefined();
    expect([...allNodes(tree)]).toHaveLength(10);
  });

  it('dà chiavi diverse a un elemento duplicato, nello stesso file o in file diversi', () => {
    const adr = {
      id: 'ADR-003',
      type: 'adr',
      header: 'ADR-003',
      title: 'Tre',
      view: 'ADR-003',
      line: 1,
    };
    const t = fileTree({
      root: '',
      folders: [],
      warnings: [],
      relationTypes: [],
      layoutOrphans: 0,
      files: [
        {
          path: 'decisions.md',
          kind: 'document',
          entries: [adr, { ...adr, line: 9 }],
          warnings: [],
        },
        {
          path: 'adr/ADR-003-tre.md',
          kind: 'document',
          element: adr,
          view: 'ADR-003',
          warnings: [],
        },
      ],
    });
    const keys = [...allNodes(t)].map((n) => n.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('una cartella che è un elemento ne mostra intestazione, titolo e stato, e apre la sua vista', () => {
    const t = fileTree(openspec);
    const change = [...allNodes(t)].find((n) => n.key === 'dir:changes/x')!;
    expect(change.data).toMatchObject({
      kind: 'folder',
      name: 'x',
      title: 'Una change',
      status: 'proposed',
      category: 'folder',
      type: 'change',
      place: { mode: 'graph', view: 'change:x' },
    });
    // La proposta, che definisce la change della sua cartella, si mostra con il nome del file.
    const proposal = [...allNodes(t)].find((n) => n.key === 'file:openspec/changes/x/proposal.md')!;
    expect([proposal.data.name, proposal.data.title, proposal.data.status]).toEqual([
      'proposal.md',
      undefined,
      undefined,
    ]);
    // La cartella è la voce della vista della change; il documento della vista è la proposta, non una delta.
    expect(nodeForPlace(t, { mode: 'graph', view: 'change:x' })!.key).toBe('dir:changes/x');
    expect(documentOf(t, 'change:x')).toBe('openspec/changes/x/proposal.md');
    // I compiti si aprono come testo, con il grafo della change per il selettore.
    const tasks = [...allNodes(t)].find((n) => n.key === 'file:openspec/changes/x/tasks.md')!;
    expect(tasks.data.place).toEqual({
      mode: 'document',
      view: 'change:x',
      path: 'openspec/changes/x/tasks.md',
    });
    // Arrivando da un file della change, la voce è quel file.
    expect(
      nodeForPlace(t, {
        mode: 'graph',
        view: 'change:x',
        path: 'openspec/changes/x/tasks.md',
      })!.key,
    ).toBe('file:openspec/changes/x/tasks.md');
    expect(nodeForPlace(t, { mode: 'graph', view: 'doc:changes/x/specs/auth/spec.md' })!.key).toBe(
      'file:openspec/changes/x/specs/auth/spec.md',
    );
  });

  it("la vista d'insieme in cima contiene tutto", () => {
    expect(tree[0]!.data!.place).toEqual({ mode: 'graph', view: 'all', overview: ALL_OVERVIEW });
  });

  it("la vista d'insieme separa la cima dai file; ogni voce ha l'icona del suo genere", () => {
    expect(tree.map((n) => n.styleClass ?? '')).toEqual(['vs-last-view', '', '', '', '']);
    const category = (key: string) => {
      const d = node(key).data;
      return [d.category, d.type ?? null];
    };
    expect(category('view:all')).toEqual(['overview', null]);
    // Le voci di elementi hanno l'icona degli elementi, con il colore del tipo dell'elemento principale.
    expect(category('file:requirements.md')).toEqual(['elements', 'requirement']);
    expect(category('file:adr/ADR-010-repo.md')).toEqual(['elements', 'adr']);
    expect(category('file:decisions.md')).toEqual(['elements', 'adr']);
    expect(category('entry:decisions.md#ADR-020#0')).toEqual(['elements', 'adr']);
    expect(category('file:diagrams/flusso.mermaid')).toEqual(['diagram', null]);
    expect(category('dir:adr')).toEqual(['folder', null]);
  });

  it("il nome della vista d'insieme segue la lingua (Requisito 18)", () => {
    expect(fileTree(files, MESSAGES.en.views)[0]!.label).toBe('Overview');
  });

  it('il filtro tiene le voci che contengono il testo, con i loro antenati aperti e i loro discendenti', () => {
    expect(filterNodes(tree, '  ')).toBe(tree);
    const keys = (nodes: ReturnType<typeof filterNodes>) => [...allNodes(nodes)].map((n) => n.key);
    expect(keys(filterNodes(tree, 'repository'))).toEqual(['dir:adr', 'file:adr/ADR-010-repo.md']);
    expect(filterNodes(tree, 'repository')[0]!.expanded).toBe(true);
    // Una voce che corrisponde porta con sé i suoi figli.
    expect(keys(filterNodes(tree, 'DECISIONS.MD'))).toEqual([
      'file:decisions.md',
      'entry:decisions.md#ADR-020#0',
    ]);
    expect(filterNodes(tree, 'nessuna voce')).toEqual([]);
  });

  it('toglie la cartella del formato dai percorsi', () => {
    const t = fileTree({
      ...files,
      root: 'spec',
      folders: [{ path: 'spec/adr', view: 'dir:adr' }],
      files: [{ path: 'spec/adr/a.md', kind: 'markdown', warnings: [] }],
    });
    expect(t[1]!.key).toBe('dir:adr');
    expect(t[1]!.label).toBe('adr');
    expect(t[1]!.data.place).toEqual({ mode: 'graph', view: 'dir:adr' });
  });
});
