import { join } from 'node:path';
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
    expect(project.name).toBe(root.split('/').pop());
    expect(project.subfolder).toBe('spec');
    expect(await projectName(join(root, 'spec', 'requirements'))).toEqual({
      name: root.split('/').pop(),
      subfolder: 'spec/requirements',
    });
    expect(await projectName(root)).toEqual({ name: root.split('/').pop(), subfolder: '' });
  });

  it('un worktree ha un file .git invece della cartella', async () => {
    const root = tempFolder({ '.git': 'gitdir: /altrove\n', 'docs/a.md': '# A\n' });
    expect(await projectName(join(root, 'docs'))).toEqual({
      name: root.split('/').pop(),
      subfolder: 'docs',
    });
  });

  it('senza repository il nome è quello della cartella aperta', async () => {
    const root = tempFolder({ 'spec/a.md': '# A\n' });
    expect(await projectName(join(root, 'spec'))).toEqual({ name: 'spec', subfolder: '' });
  });
});
