import { existsSync, linkSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { updateView } from '@visualspec/core';
import { Project, projectName } from '../src/project/project';
import { watchProject } from '../src/project/watch';
import { tempFolder } from './helpers';

describe('il progetto è la cartella aperta (ADR-001 D1)', () => {
  const repo = () =>
    tempFolder({
      '.git/HEAD': 'x\n',
      'spec/requirements.md': '# R\n\n## Requisito 1 - A\n',
      // Un file nella cartella delle specifiche non è quello del progetto.
      'spec/visualspec.layout': '%% visualspec:layout v1\n%% all node Req-1 {"x":9,"y":9}\n',
    });

  it('il nome è quello della cartella aperta, anche dentro un repository', async () => {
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

  it('layout e impostazioni stanno nella cartella aperta', async () => {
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

  it('aprendo spec/ un avviso suggerisce di aprire la cartella del progetto', async () => {
    const root = repo();
    const project = await Project.open(join(root, 'spec'));
    expect(project.ignoredWarnings).toContainEqual({
      kind: 'cartella-documenti-aperta',
      params: { folder: 'spec' },
      path: '',
    });
    expect(project.layout.views.get('all')?.nodes.get('Req-1')).toEqual({ x: 9, y: 9 });
  });

  it('un file rimasto in spec/ non si legge, e un avviso dice dove si cercano i file', async () => {
    const root = repo();
    const project = await Project.open(root);
    expect(project.layout.views.size).toBe(0);
    expect(project.ignoredWarnings).toEqual([
      {
        kind: 'file-ignorato',
        params: { expected: 'visualspec.layout' },
        path: 'spec/visualspec.layout',
      },
    ]);
    rmSync(join(root, 'spec/visualspec.layout'));
    expect((await project.refresh(['spec/visualspec.layout'])).warnings).toBe(true);
    expect(project.ignoredWarnings).toEqual([]);
  });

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
    'un collegamento che punta fuori dalla cartella aperta non si legge e non si scrive',
    async () => {
      const outside = tempFolder({ 'index.ts': 'codice\n' });
      // Con un altro nome sul disco il file si scriverebbe al suo posto: il collegamento scartato non si attraversa.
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

  it('si osservano i file della cartella del progetto, e non le sue altre cartelle', async () => {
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

  it('si osserva un file rimasto in cima alla cartella dei documenti, anche se ha spec/', async () => {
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

describe('la cartella dei documenti (ADR-012 D4)', () => {
  const custom = () =>
    tempFolder({
      'README.md': '# Progetto\n',
      'docs/specifiche/requirements.md': '# R\n\n## Requisito 1 - A\n',
      'docs/specifiche/requirements/REQ-2-b.md': '# Requisito 2 - B\n',
      'src/index.md': '# Codice\n',
    });
  const settings = (root: string) =>
    JSON.parse(readFileSync(join(root, 'visualspec.settings'), 'utf8')) as unknown;

  it('senza documenti riconoscibili si chiede la cartella, che si ricorda e vale alle aperture successive', async () => {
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

    // La scelta del formato tiene la cartella.
    await project.chooseFormat('architecture-centric');
    expect(settings(root)).toEqual({ format: 'architecture-centric', folder: 'docs/specifiche' });
  });

  it('la cartella del progetto stessa si sceglie con "."', async () => {
    const root = tempFolder({ 'note.md': '# Note\n' });
    const project = await Project.open(root);
    expect(project.choosingDocuments).toBe(true);
    await project.chooseDocuments('.');
    const again = await Project.open(root);
    expect([again.choosingDocuments, again.folder]).toEqual([false, root]);
  });

  it('non si chiede se ci sono spec/ o openspec/, o se si riconoscono documenti nel progetto', async () => {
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

  it('si rifiutano le cartelle che non sono del progetto', async () => {
    const root = custom();
    const project = await Project.open(root);
    for (const folder of ['../fuori', 'manca', '/etc', 'docs//specifiche'])
      await expect(project.chooseDocuments(folder), folder).rejects.toThrow('Cartella non valida');
    expect(existsSync(join(root, 'visualspec.settings'))).toBe(false);
  });

  it('una cartella che non esiste si segnala, e si apre la cartella del progetto', async () => {
    const root = custom();
    writeFileSync(join(root, 'visualspec.settings'), '{ "folder": "sparita" }');
    const project = await Project.open(root);
    expect([project.folder, project.choosingDocuments]).toEqual([root, false]);
    expect(project.formatWarnings).toContainEqual({
      kind: 'cartella-documenti-mancante',
      params: { folder: 'sparita' },
      path: 'visualspec.settings',
    });
  });
});
