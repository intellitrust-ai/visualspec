import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { updateView } from '@visualspec/core';
import { Project, projectName } from '../src/project/project';
import { watchProject } from '../src/project/watch';
import { tempFolder } from './helpers';

describe('nome del progetto aperto', () => {
  it('aprendo una cartella dentro un repository, il nome è quello del repository', async () => {
    const root = tempFolder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      'spec/requirements/REQ-1-a.md': '# Requisito 1 - A\n',
    });
    const project = await Project.open(join(root, 'spec'));
    expect(project.name).toBe(basename(root));
    expect(project.subfolder).toBe('spec');
    expect(await projectName(join(root, 'spec', 'requirements'))).toEqual({
      name: basename(root),
      subfolder: 'spec/requirements',
      home: root,
      prefix: '../..',
    });
    expect(await projectName(root)).toEqual({
      name: basename(root),
      subfolder: '',
      home: root,
      prefix: '',
    });
  });

  it('un worktree ha un file .git invece della cartella', async () => {
    const root = tempFolder({ '.git': 'gitdir: /altrove\n', 'docs/a.md': '# A\n' });
    expect(await projectName(join(root, 'docs'))).toEqual({
      name: basename(root),
      subfolder: 'docs',
      home: root,
      prefix: '..',
    });
  });

  it('senza repository il nome è quello della cartella aperta', async () => {
    const root = tempFolder({ 'spec/a.md': '# A\n' });
    expect(await projectName(join(root, 'spec'))).toEqual({
      name: 'spec',
      subfolder: '',
      home: join(root, 'spec'),
      prefix: '',
    });
  });

  it.skipIf(process.platform === 'win32')(
    'aprendo un collegamento simbolico, il nome è quello del repository in cui sta la cartella',
    async () => {
      const repo = tempFolder({ '.git/HEAD': 'x\n', 'spec/a.md': '# A\n' });
      const elsewhere = tempFolder();
      symlinkSync(join(repo, 'spec'), join(elsewhere, 'scorciatoia'));
      expect(await projectName(join(elsewhere, 'scorciatoia'))).toEqual({
        name: basename(repo),
        subfolder: 'spec',
        home: repo,
        prefix: '..',
      });
    },
  );
});

describe('layout e impostazioni nella cartella del repository (ADR-001 D1)', () => {
  const repo = () =>
    tempFolder({
      '.git/HEAD': 'x\n',
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      // Un file nella cartella delle specifiche non è quello del progetto.
      'spec/visualspec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":9,"y":9}\n',
    });

  it('aprendo il progetto dalla sua cartella o da spec/ si usano gli stessi file', async () => {
    const root = repo();
    const fromSpec = await Project.open(join(root, 'spec'));
    expect(fromSpec.layout.path).toBe('../visualspec.layout');
    expect(fromSpec.layout.views.size).toBe(0);
    await fromSpec.changeLayout((l) => updateView(l, 'all', { nodes: { 'Req-1': { x: 1, y: 2 } } }))
      .saved;
    await fromSpec.chooseFormat('architecture-centric');
    expect(readFileSync(join(root, 'visualspec.layout'), 'utf8')).toContain(
      '%% all node Req-1 {"x":1,"y":2}',
    );
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(true);
    expect(readFileSync(join(root, 'spec/visualspec.layout'), 'utf8')).toContain('"x":9');

    const fromRoot = await Project.open(root);
    expect(fromRoot.layout.path).toBe('visualspec.layout');
    expect(fromRoot.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 1, y: 2 });
    expect(fromRoot.format).toMatchObject({ id: 'architecture-centric', source: 'impostazioni' });
  });

  it('le impostazioni non valide si segnalano con il loro percorso dalla cartella aperta', async () => {
    const root = repo();
    writeFileSync(join(root, 'visualspec.settings'), '{ "format": "nessuno" }');
    const project = await Project.open(join(root, 'spec'));
    expect(project.formatWarnings).toContainEqual(
      expect.objectContaining({ kind: 'impostazioni-non-valide', path: '../visualspec.settings' }),
    );
  });

  it('si osservano i file della cartella del repository, e non le sue altre cartelle', async () => {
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
});
