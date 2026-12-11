import { existsSync, linkSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { updateView } from '@visualspec/core';
import { Project, projectName } from '../src/project/project';
import { watchProject } from '../src/project/watch';
import { tempFolder } from './helpers';

describe('the project is the opened folder (ADR-001 D1)', () => {
  const repo = () =>
    tempFolder({
      '.git/HEAD': 'x\n',
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      // A file in the spec folder is not the project's.
      'spec/visualspec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":9,"y":9}\n',
    });

  it('the name is that of the opened folder, also inside a repository', async () => {
    const root = repo();
    expect(await projectName(join(root, 'spec'))).toEqual({
      name: 'spec',
      subfolder: '',
      home: join(root, 'spec'),
      prefix: '',
      folder: join(root, 'spec'),
    });
    const project = await Project.open(root);
    expect([project.name, project.subfolder, project.home]).toEqual([basename(root), '', root]);
  });

  it('layout and settings are in the opened folder', async () => {
    const root = repo();
    const project = await Project.open(root);
    expect(project.layout.path).toBe('visualspec.layout');
    await project.changeLayout((l) => updateView(l, 'all', { nodes: { 'Req-1': { x: 1, y: 2 } } }))
      .saved;
    await project.chooseFormat('architecture-centric');
    expect(readFileSync(join(root, 'visualspec.layout'), 'utf8')).toContain(
      '%% all node Req-1 {"x":1,"y":2}',
    );
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(true);
  });

  it('opening spec/ a warning suggests opening the project folder', async () => {
    const root = repo();
    const project = await Project.open(join(root, 'spec'));
    expect(project.ignoredWarnings).toContainEqual({
      kind: 'documents-folder-opened',
      params: { folder: 'spec' },
      path: '',
    });
    expect(project.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 9, y: 9 });
  });

  it('a file left in spec/ is not read, and a warning says where the files are looked for', async () => {
    const root = repo();
    const project = await Project.open(root);
    expect(project.layout.views.size).toBe(0);
    expect(project.ignoredWarnings).toEqual([
      {
        kind: 'ignored-file',
        params: { expected: 'visualspec.layout' },
        path: 'spec/visualspec.layout',
      },
    ]);
    rmSync(join(root, 'spec/visualspec.layout'));
    expect((await project.refresh(['spec/visualspec.layout'])).warnings).toBe(true);
    expect(project.ignoredWarnings).toEqual([]);
  });

  it('the files left in the folders the adapters know are looked for, also without spec/', async () => {
    const root = tempFolder({
      'openspec/specs/auth/spec.md': '# auth\n',
      'openspec/visualspec.layout': '%% visualspec:layout v1\n',
    });
    expect((await Project.open(root)).ignoredWarnings).toEqual([
      {
        kind: 'ignored-file',
        params: { expected: 'visualspec.layout' },
        path: 'openspec/visualspec.layout',
      },
    ]);
  });

  it.skipIf(process.platform === 'win32')(
    'a link pointing outside the opened folder is neither read nor written',
    async () => {
      const outside = tempFolder({ 'index.ts': 'codice\n' });
      // With another name on disk the file would be written in its place: the discarded link is not followed.
      linkSync(join(outside, 'index.ts'), join(outside, 'copia.ts'));
      const root = repo();
      symlinkSync(join(outside, 'index.ts'), join(root, 'visualspec.layout'));
      const project = await Project.open(root);
      expect(project.layout.views.size).toBe(0);
      await project.changeLayout((l) =>
        updateView(l, 'all', { nodes: { 'Req-1': { x: 1, y: 2 } } }),
      ).saved;
      expect(readFileSync(join(outside, 'index.ts'), 'utf8')).toBe('codice\n');
      expect(readFileSync(join(root, 'visualspec.layout'), 'utf8')).toContain('"x":1');
    },
  );

  it.skipIf(process.platform === 'win32')(
    'folders outside the project are not looked at, nor is the file in use through a link',
    async () => {
      const outside = tempFolder({ 'visualspec.layout': '%% visualspec:layout v1\n' });
      const root = repo();
      symlinkSync(outside, join(root, 'openspec'));
      symlinkSync(join(root, 'spec/visualspec.layout'), join(root, 'visualspec.layout'));
      const project = await Project.open(root);
      expect(project.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 9, y: 9 });
      expect(project.ignoredWarnings).toEqual([]);
    },
  );

  it('the files of the project folder are watched, and not its other folders', async () => {
    const root = repo();
    const seen: string[] = [];
    const stop = await watchProject(join(root, 'spec'), {
      home: root,
      poll: false,
      failed: () => {},
      changed: (paths) => seen.push(...paths),
    });
    try {
      writeFileSync(join(root, 'README.md'), '# Fuori\n');
      writeFileSync(join(root, 'visualspec.layout'), '%% visualspec:layout v1\n');
      await expect.poll(() => seen, { timeout: 3000 }).toContain('../visualspec.layout');
      expect(seen).not.toContain('../README.md');
    } finally {
      await stop();
    }
  });

  it('a file left at the top of the documents folder is watched, even with spec/', async () => {
    const root = tempFolder({
      'sub/spec/requirements.md': '# R\n',
      'sub/visualspec.layout': '%% visualspec:layout v1\n',
    });
    const seen: string[] = [];
    const stop = await watchProject(join(root, 'sub'), {
      home: root,
      poll: false,
      failed: () => {},
      changed: (paths) => seen.push(...paths),
    });
    try {
      rmSync(join(root, 'sub/visualspec.layout'));
      await expect.poll(() => seen, { timeout: 3000 }).toContain('visualspec.layout');
    } finally {
      await stop();
    }
  });
});

describe('the documents folder (ADR-012 D4)', () => {
  const custom = () =>
    tempFolder({
      'README.md': '# Progetto\n',
      'docs/specifiche/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'docs/specifiche/requirements/REQ-2-b.md': '# Requisito 2 - B\n',
      'src/index.md': '# Codice\n',
    });
  const settings = (root: string) =>
    JSON.parse(readFileSync(join(root, 'visualspec.settings'), 'utf8')) as unknown;

  it('without recognisable documents the folder is asked for, remembered and used at later openings', async () => {
    const root = custom();
    const first = await Project.open(root);
    expect(first.choosingDocuments).toBe(true);
    await first.chooseDocuments('docs/specifiche');
    expect(settings(root)).toEqual({ folder: 'docs/specifiche' });

    const project = await Project.open(root);
    expect(project.choosingDocuments).toBe(false);
    expect(project.folder).toBe(join(root, 'docs/specifiche'));
    expect([project.home, project.subfolder]).toEqual([root, 'docs/specifiche']);
    expect(project.layout.path).toBe('../../visualspec.layout');
    expect([...project.resolved.elements.keys()]).toEqual(
      expect.arrayContaining(['Req-1', 'Req-2']),
    );

    // The choice of the format keeps the folder.
    await project.chooseFormat('architecture-centric');
    expect(settings(root)).toEqual({ format: 'architecture-centric', folder: 'docs/specifiche' });
  });

  it('the project folder itself is chosen with "."', async () => {
    const root = tempFolder({ 'note.md': '# Note\n' });
    const project = await Project.open(root);
    expect(project.choosingDocuments).toBe(true);
    await project.chooseDocuments('.');
    const again = await Project.open(root);
    expect([again.choosingDocuments, again.folder]).toEqual([false, root]);
  });

  it('it does not ask if there are spec/ or openspec/, or if documents are recognised in the project', async () => {
    for (const files of <Record<string, string>[]>[
      { 'spec/.gitkeep': '' },
      { 'openspec/.gitkeep': '' },
      { 'requirements.md': '# R\n\n## Requisito 1 - A\n' },
    ]) {
      expect((await Project.open(tempFolder(files))).choosingDocuments, Object.keys(files)[0]).toBe(
        false,
      );
    }
  });

  it("folders that are not the project's are rejected", async () => {
    const root = custom();
    const project = await Project.open(root);
    for (const folder of ['../outside', 'manca', '/etc', 'docs//specifiche'])
      await expect(project.chooseDocuments(folder), folder).rejects.toThrow('Invalid folder');
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(false);
  });

  it('a folder that does not exist is reported, and the project folder opens', async () => {
    const root = custom();
    writeFileSync(join(root, 'visualspec.settings'), '{ "folder": "sparita" }');
    const project = await Project.open(root);
    expect([project.folder, project.choosingDocuments]).toEqual([root, false]);
    expect(project.formatWarnings).toContainEqual({
      kind: 'missing-documents-folder',
      params: { folder: 'sparita' },
      path: 'visualspec.settings',
    });
  });
});
