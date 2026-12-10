import { readdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { FolderListing, ProjectFolderListing } from '@visualspec/protocol';
import { inside, skipDir } from './fs';
import { ProjectError } from './project';

/**
 * Il selettore delle cartelle (ADR-002 D2): le sottocartelle di una cartella, solo i nomi. È l'unica risposta del
 * server che riguarda percorsi fuori dal progetto, e non restituisce mai il contenuto dei file (ADR-002 D3).
 */
export async function listFolders(path: string): Promise<FolderListing> {
  const dir = resolve(path);
  const info = await stat(dir).catch(() => undefined);
  if (!info?.isDirectory()) throw new ProjectError(`Non è una cartella: ${dir}`);
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => {
    throw new ProjectError(`Cartella non leggibile: ${dir}`);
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
 * Le sottocartelle di una cartella del progetto (`path`, relativa e con `/`), per la scelta della cartella dei
 * documenti (ADR-012 D4): solo i nomi, senza cartelle nascoste né dipendenze, e mai fuori dal progetto, neanche
 * attraverso un collegamento (ADR-002 D3).
 */
export async function listProjectFolders(
  home: string,
  path: string,
): Promise<ProjectFolderListing> {
  const parts = path ? path.split('/') : [];
  if (parts.some((p) => p === '' || p === '.' || p === '..' || skipDir(p)))
    throw new ProjectError(`Cartella non valida: ${path}`);
  const dir = await realpath(join(home, ...parts)).catch(() => undefined);
  if (!dir || !inside(home, dir) || !(await stat(dir)).isDirectory())
    throw new ProjectError(`Non è una cartella del progetto: ${path}`);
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
