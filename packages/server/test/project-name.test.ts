import { symlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Project, projectName } from '../src/project/project';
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
    });
    expect(await projectName(root)).toEqual({ name: basename(root), subfolder: '' });
  });

  it('un worktree ha un file .git invece della cartella', async () => {
    const root = tempFolder({ '.git': 'gitdir: /altrove\n', 'docs/a.md': '# A\n' });
    expect(await projectName(join(root, 'docs'))).toEqual({
      name: basename(root),
      subfolder: 'docs',
    });
  });

  it('senza repository il nome è quello della cartella aperta', async () => {
    const root = tempFolder({ 'spec/a.md': '# A\n' });
    expect(await projectName(join(root, 'spec'))).toEqual({ name: 'spec', subfolder: '' });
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
      });
    },
  );
});
