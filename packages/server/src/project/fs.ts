import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import type { ProjectFile } from '@visualspec/core';

/**
 * Adattatore per il file system (ADR-002 D1): elenca e legge i file del progetto per il nucleo, che non accede mai
 * al disco. Non esce mai dalla cartella del progetto (ADR-002 D3): un collegamento simbolico vale solo se punta
 * dentro il progetto.
 */

/** File che il nucleo riconosce (format.md, sezione 1): solo questi si elencano. */
const RELEVANT = /\.(md|mermaid)$|^visualspec\.layout$/i;
/** Cartelle saltate: nascoste e dipendenze (format.md, sezione 1). */
const skipDir = (name: string) => name.startsWith('.') || name === 'node_modules';

/** `child` è `root` o sta dentro `root`. */
export const inside = (root: string, child: string) =>
  child === root || child.startsWith(root.endsWith(sep) ? root : root + sep);

/**
 * I percorsi dei file del progetto, relativi alla cartella e separati da `/`. Si percorre solo la cartella delle
 * specifiche: `spec/` se esiste, altrimenti la cartella del progetto.
 */
export async function listFiles(folder: string): Promise<string[]> {
  const root = await realpath(folder);
  const spec = join(root, 'spec');
  const start = (await stat(spec).catch(() => undefined))?.isDirectory() ? spec : root;
  const out: string[] = [];
  const visited = new Set<string>();

  const walk = async (dir: string) => {
    if (visited.has(dir)) return; // collegamenti che tornano su una cartella già vista
    visited.add(dir);
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      let path = join(dir, entry.name);
      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      if (entry.isSymbolicLink()) {
        const real = await realpath(path).catch(() => undefined);
        if (!real || !inside(root, real)) continue;
        const info = await stat(real).catch(() => undefined);
        isDir = !!info?.isDirectory();
        isFile = !!info?.isFile();
        if (isDir) path = real;
      }
      if (isDir && !skipDir(entry.name)) await walk(path);
      else if (isFile && RELEVANT.test(entry.name)) {
        out.push(relative(root, join(dir, entry.name)).split(sep).join('/'));
      }
    }
  };
  await walk(start);
  return out.sort();
}

/**
 * Testo di un file in UTF-8 (ADR-006 D4): il BOM iniziale si toglie, le sequenze non valide si sostituiscono e il
 * file viene segnalato.
 */
export async function readText(folder: string, path: string): Promise<ProjectFile> {
  const bytes = await readFile(await safePath(folder, path));
  try {
    return { path, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { path, text: new TextDecoder('utf-8').decode(bytes), invalidEncoding: true };
  }
}

/** Il percorso sul disco di un file del progetto; errore se è fuori dal progetto, anche tramite collegamenti. */
export async function safePath(folder: string, path: string): Promise<string> {
  const root = await realpath(folder);
  const target = join(root, ...path.split('/'));
  const real = await realpath(target);
  if (!inside(root, target) || !inside(root, real)) {
    throw new Error(`Percorso fuori dal progetto: ${path}`);
  }
  // Un file raggiunto tramite un collegamento resta valido: il controllo è sul percorso reale.
  if ((await lstat(real)).isDirectory()) throw new Error(`Non è un file: ${path}`);
  return real;
}
