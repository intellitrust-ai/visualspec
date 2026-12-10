import { existsSync, linkSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
      folder: join(root, 'spec', 'requirements'),
    });
    expect(await projectName(root)).toEqual({
      name: basename(root),
      subfolder: '',
      home: root,
      prefix: '',
      folder: root,
    });
  });

  it('un worktree ha un file .git invece della cartella', async () => {
    const root = tempFolder({ '.git': 'gitdir: /altrove\n', 'docs/a.md': '# A\n' });
    expect(await projectName(join(root, 'docs'))).toEqual({
      name: basename(root),
      subfolder: 'docs',
      home: root,
      prefix: '..',
      folder: join(root, 'docs'),
    });
  });

  it('senza repository il progetto è la cartella aperta, o quella che contiene spec/ o openspec/', async () => {
    const root = tempFolder({
      'spec/a.md': '# A\n',
      'openspec/specs/x/spec.md': '# x\n',
      'docs/a.md': '',
    });
    const aperta = (folder: string) => ({ home: folder, prefix: '', folder, subfolder: '' });
    expect(await projectName(join(root, 'docs'))).toEqual({
      name: 'docs',
      ...aperta(join(root, 'docs')),
    });
    expect(await projectName(root)).toEqual({ name: basename(root), ...aperta(root) });
    for (const sub of ['spec', 'openspec'])
      expect(await projectName(join(root, sub))).toEqual({
        name: basename(root),
        subfolder: sub,
        home: root,
        prefix: '..',
        folder: join(root, sub),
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
        folder: join(repo, 'spec'),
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

  it('un file rimasto in spec/ non si legge, e un avviso dice dove si cercano i file', async () => {
    const root = repo();
    const project = await Project.open(root);
    expect(project.ignoredWarnings).toEqual([
      {
        kind: 'file-ignorato',
        params: { expected: 'visualspec.layout' },
        path: 'spec/visualspec.layout',
      },
    ]);
    expect((await Project.open(join(root, 'spec'))).ignoredWarnings).toEqual([
      {
        kind: 'file-ignorato',
        params: { expected: '../visualspec.layout' },
        path: 'visualspec.layout',
      },
    ]);
    rmSync(join(root, 'spec/visualspec.layout'));
    expect((await project.refresh(['spec/visualspec.layout'])).warnings).toBe(true);
    expect(project.ignoredWarnings).toEqual([]);
  });

  it.skipIf(process.platform === 'win32')(
    'un collegamento che punta fuori dalla cartella aperta non si legge e non si scrive',
    async () => {
      const root = repo();
      writeFileSync(join(root, 'index.ts'), 'codice\n');
      // Con un altro nome sul disco il file si scriverebbe al suo posto: il collegamento scartato non si attraversa.
      linkSync(join(root, 'index.ts'), join(root, 'copia.ts'));
      symlinkSync(join(root, 'index.ts'), join(root, 'visualspec.layout'));
      const project = await Project.open(join(root, 'spec'));
      expect(project.layout.views.size).toBe(0);
      await project.changeLayout((l) =>
        updateView(l, 'all', { nodes: { 'Req-1': { x: 1, y: 2 } } }),
      ).saved;
      expect(readFileSync(join(root, 'index.ts'), 'utf8')).toBe('codice\n');
      expect(readFileSync(join(root, 'visualspec.layout'), 'utf8')).toContain('"x":1');
    },
  );

  it('si cercano i file rimasti nelle cartelle che gli adattatori conoscono, anche senza spec/', async () => {
    const root = tempFolder({
      'openspec/specs/auth/spec.md': '# auth\n',
      'openspec/visualspec.layout': '%% visualspec:layout v1\n',
    });
    expect((await Project.open(root)).ignoredWarnings).toEqual([
      {
        kind: 'file-ignorato',
        params: { expected: 'visualspec.layout' },
        path: 'openspec/visualspec.layout',
      },
    ]);
  });

  it.skipIf(process.platform === 'win32')(
    'non si guardano le cartelle fuori dal progetto, né il file in uso tramite un collegamento',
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

  it('si osserva un file rimasto in cima alla cartella aperta, anche se ha spec/', async () => {
    const root = tempFolder({
      '.git/HEAD': 'x\n',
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

describe('la cartella dei documenti nelle impostazioni (ADR-012 D4)', () => {
  const repo = () =>
    tempFolder({
      '.git/HEAD': 'x\n',
      'docs/specifiche/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'docs/specifiche/requirements/REQ-2-b.md': '# Requisito 2 - B\n',
      'spec/requirements.md': '# R\n\n## Requisito 9 - Z\n',
      'spec/requirements/REQ-8-y.md': '# Requisito 8 - Y\n',
    });
  const settings = (root: string) =>
    JSON.parse(readFileSync(join(root, 'visualspec.settings'), 'utf8')) as unknown;

  it('aperta una cartella con un altro nome, la si ricorda e la si riapre dalla cartella del progetto', async () => {
    const root = repo();
    await Project.open(join(root, 'docs/specifiche'));
    expect(settings(root)).toEqual({ folder: 'docs/specifiche' });

    const project = await Project.open(root);
    expect(project.folder).toBe(join(root, 'docs/specifiche'));
    expect(project.subfolder).toBe('docs/specifiche');
    expect(project.layout.path).toBe('../../visualspec.layout');
    expect([...project.resolved.elements.keys()]).toContain('Req-1');

    // La scelta del formato tiene la cartella.
    await project.chooseFormat('architecture-centric');
    expect(settings(root)).toEqual({ format: 'architecture-centric', folder: 'docs/specifiche' });
  });

  it('non si ricordano le cartelle che gli adattatori conoscono, né quelle dentro la cartella ricordata', async () => {
    const root = repo();
    await Project.open(join(root, 'spec'));
    await Project.open(join(root, 'spec/requirements'));
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(false);
    await Project.open(join(root, 'docs/specifiche'));
    await Project.open(join(root, 'docs/specifiche/requirements'));
    expect(settings(root)).toEqual({ folder: 'docs/specifiche' });
  });

  it('una cartella che non esiste si segnala, e si apre la cartella del progetto', async () => {
    const root = repo();
    writeFileSync(join(root, 'visualspec.settings'), '{ "folder": "sparita" }');
    const project = await Project.open(root);
    expect(project.folder).toBe(root);
    expect(project.formatWarnings).toContainEqual({
      kind: 'cartella-documenti-mancante',
      params: { folder: 'sparita' },
      path: 'visualspec.settings',
    });
  });

  it('senza repository vale la cartella scritta a mano, e i file restano nella cartella del progetto', async () => {
    const root = tempFolder({ 'docs/requirements.md': '# R\n\n## Requisito 1 - A\n' });
    writeFileSync(join(root, 'visualspec.settings'), '{ "folder": "docs" }');
    const project = await Project.open(root);
    expect(project.folder).toBe(join(root, 'docs'));
    expect(project.layout.path).toBe('../visualspec.layout');
    expect(project.home).toBe(root);
  });
});
