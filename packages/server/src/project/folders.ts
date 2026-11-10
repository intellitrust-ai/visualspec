import { readdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { FolderListing } from '@visualspec/protocol';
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
