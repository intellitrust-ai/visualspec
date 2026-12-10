import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listFiles, readText, safePath } from '../src/project/fs';
import { listFolders } from '../src/project/folders';
import { Project } from '../src/project/project';
import { tempFolder } from './helpers';

const paths = async (root: string) => (await listFiles(root)).map((f) => f.path);

describe('adattatore per il file system (ADR-002 D1, ADR-006 D4)', () => {
  it('elenca solo la cartella delle specifiche, senza cartelle nascoste né dipendenze', async () => {
    const root = tempFolder({
      'README.md': '# Fuori da spec',
      'spec/requirements.md': '# Requisiti',
      'spec/model/dominio.mermaid': 'graph LR',
      'spec/visualspec.layout': '',
      'spec/immagine.png': '',
      'spec/.bozze/segreto.md': '',
      'spec/node_modules/x/README.md': '',
    });
    // `visualspec.layout` non è un documento: sta nella cartella del repository (ADR-001 D1).
    expect(await paths(root)).toEqual(['spec/model/dominio.mermaid', 'spec/requirements.md']);
  });

  it('senza spec/ elenca la cartella del progetto', async () => {
    const root = tempFolder({ 'requirements.md': '# Requisiti', 'node_modules/a/b.md': '' });
    expect(await paths(root)).toEqual(['requirements.md']);
  });

  it('legge UTF-8 senza il BOM e segnala le sequenze non valide', async () => {
    const root = tempFolder({
      'spec/a.md': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('# Già\r\n')]),
      'spec/b.md': Buffer.from([0x23, 0x20, 0xff, 0x0a]),
    });
    const [a, b] = await Promise.all((await listFiles(root)).map(readText));
    expect(a).toEqual({ path: 'spec/a.md', text: '# Già\r\n' });
    expect(b!.invalidEncoding).toBe(true);
    expect(b!.text).toBe('# �\n');
  });

  it('una cartella raggiunta tramite un collegamento ha il percorso del collegamento', async () => {
    const root = tempFolder({
      'spec/requirements.md': '# Requisiti',
      'condivisi/adr/ADR-001-x.md': '# ADR 001 - X',
    });
    symlinkSync(join(root, 'condivisi/adr'), join(root, 'spec/adr'));
    expect(await listFiles(root)).toEqual([
      { path: 'spec/adr/ADR-001-x.md', disk: join(root, 'condivisi/adr/ADR-001-x.md') },
      { path: 'spec/requirements.md', disk: join(root, 'spec/requirements.md') },
    ]);
  });

  it.skipIf(process.getuid?.() === 0)(
    "un file che non si legge resta con il codice dell'errore",
    async () => {
      const root = tempFolder({ 'spec/a.md': '# A' });
      chmodSync(join(root, 'spec/a.md'), 0o000);
      const [a] = await listFiles(root);
      expect(await readText(a!)).toEqual({ path: 'spec/a.md', unreadable: 'EACCES' });
      expect(await readText({ path: 'spec/b.md', disk: join(root, 'spec/b.md') })).toEqual({
        path: 'spec/b.md',
        unreadable: 'ENOENT',
      });
    },
  );

  it('non esce dal progetto, nemmeno tramite collegamenti simbolici', async () => {
    const outside = tempFolder({ 'segreto.md': '# Segreto' });
    const root = tempFolder({ 'spec/requirements.md': '# Requisiti', 'spec/vero.md': '# Vero' });
    symlinkSync(join(outside, 'segreto.md'), join(root, 'spec/link.md'));
    symlinkSync(outside, join(root, 'spec/fuori'));
    symlinkSync(join(root, 'spec/vero.md'), join(root, 'spec/dentro.md'));
    symlinkSync(join(root, 'spec'), join(root, 'spec/ciclo'));
    expect(await paths(root)).toEqual(['spec/dentro.md', 'spec/requirements.md', 'spec/vero.md']);
    await expect(safePath(root, 'spec/link.md')).rejects.toThrow('fuori dal progetto');
    await expect(safePath(root, '../' + 'x.md')).rejects.toThrow();
    await expect(safePath(root, 'spec/fuori/segreto.md')).rejects.toThrow('fuori dal progetto');
    expect(await safePath(root, 'spec/dentro.md')).toBe(join(root, 'spec/vero.md'));
  });
});

describe('progetto', () => {
  it('apre una cartella: legge e risolve i documenti', async () => {
    const root = tempFolder({
      'spec/requirements.md': '# Requisiti\n\n## Requisito 1 - Uno\n- **Correlato:** ADR-1\n',
      'spec/adr/ADR-001-x.md': '# ADR 001 - X\n',
    });
    const p = await Project.open(root);
    expect(p.folder).toBe(root);
    expect([...p.resolved.elements.keys()]).toEqual(['Req-1', 'ADR-001']);
    expect(p.resolved.relations.map((r) => `${r.from}>${r.type}>${r.to}`)).toEqual([
      'Req-1>related>ADR-001',
    ]);
    expect(p.text('spec/adr/ADR-001-x.md')).toBe('# ADR 001 - X\n');
  });

  it.skipIf(process.getuid?.() === 0)(
    'un file che non si legge non impedisce di aprire il progetto (Requisito 14)',
    async () => {
      const root = tempFolder({
        'spec/requirements.md': '# Requisiti\n\n## Requisito 1 - Uno\n',
        'spec/adr/ADR-001-x.md': '# ADR 001 - X\n',
      });
      chmodSync(join(root, 'spec/adr/ADR-001-x.md'), 0o000);
      const p = await Project.open(root);
      expect([...p.resolved.elements.keys()]).toEqual(['Req-1']);
      const doc = p.resolved.content.documents.find((d) => d.path === 'spec/adr/ADR-001-x.md')!;
      expect(doc.warnings).toEqual([
        {
          kind: 'file-non-leggibile',
          params: { reason: 'EACCES' },
          path: 'spec/adr/ADR-001-x.md',
        },
      ]);
    },
  );

  it('una cartella che non esiste non si apre', async () => {
    await expect(Project.open(join(tempFolder(), 'manca'))).rejects.toThrow('Non è una cartella');
  });
});

describe('selettore delle cartelle (ADR-002 D2)', () => {
  it('elenca solo le sottocartelle non nascoste, con la cartella che le contiene', async () => {
    const root = tempFolder({ 'b/x.md': '', 'A/x.md': '', '.git/x': '', 'file.md': '' });
    mkdirSync(join(root, 'spec'));
    writeFileSync(join(root, 'spec/requirements.md'), '');
    const listing = await listFolders(root);
    expect(listing).toEqual({
      path: root,
      parent: join(root, '..'),
      folders: ['A', 'b', 'spec'],
      hasSpec: true,
    });
    expect((await listFolders('/')).parent).toBeNull();
  });
});
