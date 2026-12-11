import { readdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { FolderListing, ProjectFolderListing } from '@visualspec/protocol';
import { inside, skipDir } from './fs';
import { ProjectError } from './project';

/**
 * The folder picker (ADR-002 D2): the subfolders of a folder, names only. It is the only server response about paths
 * outside the project, and it never returns the content of files (ADR-002 D3).
 */
export async function listFolders(path: string): Promise<FolderListing> {
  const dir = resolve(path);
  const info = await stat(dir).catch(() => undefined);
  if (!info?.isDirectory()) throw new ProjectError('not-a-folder', `Not a folder: ${dir}`);
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => {
    throw new ProjectError('unreadable-folder', `Folder not readable: ${dir}`);
  });
  const folders: string[] = [];
  let hasSpec = false;
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const isDir =
      e.isDirectory() ||
      (e.isSymbolicLink() &&
        !!(await stat(join(dir, e.name)).catch(() => undefined))?.isDirectory());
    if (!isDir) continue;
    folders.push(e.name);
    if (e.name === 'spec') hasSpec = true;
  }
  folders.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  const parent = dirname(dir);
  return { path: dir, parent: parent === dir ? null : parent, folders, hasSpec };
}

/**
 * The subfolders of a project folder (`path`, relative and with `/`), for choosing the documents folder (ADR-012 D4):
 * names only, without hidden folders or dependencies, and never outside the project, not even through a link
 * (ADR-002 D3).
 */
export async function listProjectFolders(
  home: string,
  path: string,
): Promise<ProjectFolderListing> {
  const parts = path ? path.split('/') : [];
  if (parts.some((p) => p === '' || p === '.' || p === '..' || skipDir(p)))
    throw new ProjectError('invalid-folder', `Invalid folder: ${path}`);
  const dir = await realpath(join(home, ...parts)).catch(() => undefined);
  if (!dir || !inside(home, dir) || !(await stat(dir)).isDirectory())
    throw new ProjectError('outside-project', `Not a project folder: ${path}`);
  const folders: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (skipDir(e.name)) continue;
    const real = await realpath(join(dir, e.name)).catch(() => undefined);
    if (!real || !inside(home, real) || !(await stat(real).catch(() => undefined))?.isDirectory())
      continue;
    folders.push(e.name);
  }
  folders.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return { path, folders };
}
