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
          kind: 'missing-title',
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

/** An OpenSpec project: a folder with elements and a change, which is a folder. */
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

describe('the file list (Requirement 4; ADR-012 D5)', () => {
  const tree = fileTree(files);
  const node = (key: string) => [...allNodes(tree)].find((n) => n.key === key)!;

  it('puts the overview at the top, then the folders and the files in order', () => {
    expect(tree.map((n) => n.key)).toEqual([
      'view:all',
      'dir:adr',
      'dir:diagrams',
      'file:decisions.md',
      'file:requirements.md',
    ]);
    expect(tree[1]!.children!.map((n) => n.data!.name)).toEqual(['ADR-002', 'ADR-010']);
  });

  it('a folder with elements opens its view; one without elements opens nothing', () => {
    expect(node('dir:adr').data.place).toEqual({ mode: 'graph', view: 'dir:adr' });
    expect(node('dir:adr').selectable).toBe(true);
    expect(node('dir:diagrams').data.place).toBeUndefined();
    expect(node('dir:diagrams').selectable).toBe(false);
  });

  it('shows number, title, status and warnings, and the elements of a document that has several under the document', () => {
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

  it('the label is the filter text', () => {
    expect(tree[1]!.children![1]!.label).toBe('ADR-010 Repository ADR-010-repo.md');
  });

  it('finds the entry of a place and the document of a view', () => {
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

  it('gives different keys to a duplicate element, in the same file or in different files', () => {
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

  it('a folder that is an element shows its header, title and status, and opens its view', () => {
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
    // The proposal, which defines the change of its folder, is shown with the file name.
    const proposal = [...allNodes(t)].find((n) => n.key === 'file:openspec/changes/x/proposal.md')!;
    expect([proposal.data.name, proposal.data.title, proposal.data.status]).toEqual([
      'proposal.md',
      undefined,
      undefined,
    ]);
    // The folder is the entry of the change's view; the view's document is the proposal, not a delta.
    expect(nodeForPlace(t, { mode: 'graph', view: 'change:x' })!.key).toBe('dir:changes/x');
    expect(documentOf(t, 'change:x')).toBe('openspec/changes/x/proposal.md');
    // The tasks open as text, with the change's graph for the switch.
    const tasks = [...allNodes(t)].find((n) => n.key === 'file:openspec/changes/x/tasks.md')!;
    expect(tasks.data.place).toEqual({
      mode: 'document',
      view: 'change:x',
      path: 'openspec/changes/x/tasks.md',
    });
    // Coming from a file of the change, the entry is that file.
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

  it('the overview at the top holds everything', () => {
    expect(tree[0]!.data!.place).toEqual({ mode: 'graph', view: 'all', overview: ALL_OVERVIEW });
  });

  it('the overview separates the top from the files; every entry has the icon of its kind', () => {
    expect(tree.map((n) => n.styleClass ?? '')).toEqual(['vs-last-view', '', '', '', '']);
    const category = (key: string) => {
      const d = node(key).data;
      return [d.category, d.type ?? null];
    };
    expect(category('view:all')).toEqual(['overview', null]);
    // Entries of elements have the elements icon, with the colour of the main element's type.
    expect(category('file:requirements.md')).toEqual(['elements', 'requirement']);
    expect(category('file:adr/ADR-010-repo.md')).toEqual(['elements', 'adr']);
    expect(category('file:decisions.md')).toEqual(['elements', 'adr']);
    expect(category('entry:decisions.md#ADR-020#0')).toEqual(['elements', 'adr']);
    expect(category('file:diagrams/flusso.mermaid')).toEqual(['diagram', null]);
    expect(category('dir:adr')).toEqual(['folder', null]);
  });

  it('the overview name follows the language (Requirement 18)', () => {
    expect(fileTree(files, MESSAGES.en.views)[0]!.label).toBe('Overview');
  });

  it('the filter keeps the entries that contain the text, with their ancestors open and their descendants', () => {
    expect(filterNodes(tree, '  ')).toBe(tree);
    const keys = (nodes: ReturnType<typeof filterNodes>) => [...allNodes(nodes)].map((n) => n.key);
    expect(keys(filterNodes(tree, 'repository'))).toEqual(['dir:adr', 'file:adr/ADR-010-repo.md']);
    expect(filterNodes(tree, 'repository')[0]!.expanded).toBe(true);
    // A matching entry brings its children with it.
    expect(keys(filterNodes(tree, 'DECISIONS.MD'))).toEqual([
      'file:decisions.md',
      'entry:decisions.md#ADR-020#0',
    ]);
    expect(filterNodes(tree, 'nessuna voce')).toEqual([]);
  });

  it('removes the format folder from the paths', () => {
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
