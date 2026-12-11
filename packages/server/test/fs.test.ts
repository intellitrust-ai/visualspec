import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listFiles, readText, safePath } from '../src/project/fs';
import { listFolders } from '../src/project/folders';
import { Project } from '../src/project/project';
import { tempFolder } from './helpers';

const paths = async (root: string) => (await listFiles(root)).map((f) => f.path);

describe('file system adapter (ADR-002 D1, ADR-006 D4)', () => {
  it('lists only the spec folder, without hidden folders or dependencies', async () => {
    const root = tempFolder({
      'README.md': '# Outside spec',
      'spec/requirements.md': '# Requisiti',
      'spec/model/dominio.mermaid': 'graph LR',
      'spec/visualspec.layout': '',
      'spec/immagine.png': '',
      'spec/.bozze/secret.md': '',
      'spec/node_modules/x/README.md': '',
    });
    // `visualspec.layout` is not a document: it is in the project folder (ADR-001 D1).
    expect(await paths(root)).toEqual(['spec/model/dominio.mermaid', 'spec/requirements.md']);
  });

  it('without spec/ it lists the project folder', async () => {
    const root = tempFolder({ 'requirements.md': '# Requisiti', 'node_modules/a/b.md': '' });
    expect(await paths(root)).toEqual(['requirements.md']);
  });

  it('reads UTF-8 without the BOM and reports invalid sequences', async () => {
    const root = tempFolder({
      'spec/a.md': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('# Già\r\n')]),
      'spec/b.md': Buffer.from([0x23, 0x20, 0xff, 0x0a]),
    });
    const [a, b] = await Promise.all((await listFiles(root)).map(readText));
    expect(a).toEqual({ path: 'spec/a.md', text: '# Già\r\n' });
    expect(b!.invalidEncoding).toBe(true);
    expect(b!.text).toBe('# �\n');
  });

  it("a folder reached through a link has the link's path", async () => {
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
    'a file that cannot be read stays with the error code',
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

  it('does not leave the project, not even through symbolic links', async () => {
    const outside = tempFolder({ 'secret.md': '# Secret' });
    const root = tempFolder({ 'spec/requirements.md': '# Requisiti', 'spec/vero.md': '# Vero' });
    symlinkSync(join(outside, 'secret.md'), join(root, 'spec/link.md'));
    symlinkSync(outside, join(root, 'spec/outside'));
    symlinkSync(join(root, 'spec/vero.md'), join(root, 'spec/dentro.md'));
    symlinkSync(join(root, 'spec'), join(root, 'spec/ciclo'));
    expect(await paths(root)).toEqual(['spec/dentro.md', 'spec/requirements.md', 'spec/vero.md']);
    await expect(safePath(root, 'spec/link.md')).rejects.toThrow('outside the project');
    await expect(safePath(root, '../' + 'x.md')).rejects.toThrow();
    await expect(safePath(root, 'spec/outside/secret.md')).rejects.toThrow('outside the project');
    expect(await safePath(root, 'spec/dentro.md')).toBe(join(root, 'spec/vero.md'));
  });
});

describe('project', () => {
  it('opens a folder: reads and resolves the documents', async () => {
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
    'a file that cannot be read does not prevent opening the project (Requirement 14)',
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
          kind: 'unreadable-file',
          params: { reason: 'EACCES' },
          path: 'spec/adr/ADR-001-x.md',
        },
      ]);
    },
  );

  it('a folder that does not exist does not open', async () => {
    await expect(Project.open(join(tempFolder(), 'missing'))).rejects.toThrow('Not a folder');
  });
});

describe('folder picker (ADR-002 D2)', () => {
  it('lists only the non-hidden subfolders, with the folder containing them', async () => {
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
