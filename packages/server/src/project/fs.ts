import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { listingRoots, type ProjectFile } from '@visualspec/core';

/**
 * Adattatore per il file system (ADR-002 D1): elenca e legge i file del progetto per il nucleo, che non accede mai
 * al disco. Non esce mai dalla cartella del progetto (ADR-002 D3): un collegamento simbolico vale solo se punta
 * dentro il progetto.
 */

/** File che il nucleo riconosce (format-archcentric.md, sezione 1; ADR-012 D4): solo questi si elencano. */
export const RELEVANT = /\.(md|mermaid)$/i;
/**
 * I file dell'applicazione, `visualspec.layout` e `visualspec.settings` (ADR-001 D1; ADR-012 D4): non si elencano con
 * i documenti, perché stanno nella cartella del repository, che può essere sopra la cartella aperta (`findOwnFile`).
 */
export const OWN_FILE = /^visualspec\.(layout|settings)$/i;
/** Cartelle saltate: nascoste e dipendenze (format-archcentric.md, sezione 1). */
export const skipDir = (name: string) => name.startsWith('.') || name === 'node_modules';

/** `child` è `root` o sta dentro `root`. */
export const inside = (root: string, child: string) =>
  child === root || child.startsWith(root.endsWith(sep) ? root : root + sep);

/** Un file del progetto: il percorso con cui il progetto lo vede e il file sul disco, già controllato. */
export interface ListedFile {
  /** Percorso relativo alla cartella del progetto, separato da `/`; attraverso i collegamenti è quello del link. */
  path: string;
  /** Percorso reale sul disco, dentro il progetto. */
  disk: string;
}

/**
 * Le cartelle da elencare e osservare, relative al progetto (ADR-012 D4): la cartella delle specifiche (`spec/` se
 * esiste, altrimenti il progetto) e quelle dei formati, come `openspec/`, se esistono.
 */
export async function projectRoots(folder: string): Promise<{ specRoot: string; roots: string[] }> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const dirs: string[] = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const isDir =
      e.isDirectory() ||
      (e.isSymbolicLink() &&
        !!(await stat(join(folder, e.name)).catch(() => undefined))?.isDirectory());
    if (isDir) dirs.push(e.name);
  }
  return listingRoots(dirs);
}

/**
 * I file del progetto, in ordine di percorso. Si percorrono solo le cartelle dei formati (`projectRoots`). Un file o
 * una cartella raggiunti tramite un collegamento simbolico hanno il percorso del collegamento, così restano dove
 * l'autore li ha messi (format-archcentric.md, sezione 1).
 */
export async function listFiles(folder: string): Promise<ListedFile[]> {
  return (await listProject(folder)).files;
}

/**
 * I file del progetto (`listFiles`) e la sua cartella delle specifiche: `spec` se la cartella esiste, anche senza
 * documenti (format-archcentric.md, sezione 1). Il nucleo la riceve così com'è, perché dai soli percorsi non si vede.
 */
export async function listProject(
  folder: string,
): Promise<{ specRoot: string; files: ListedFile[] }> {
  const root = await realpath(folder);
  const out: ListedFile[] = [];
  const visited = new Set<string>();

  /** `disk` è il percorso reale della cartella, `logical` il suo percorso nel progetto. */
  const walk = async (disk: string, logical: string) => {
    if (visited.has(disk)) return; // collegamenti che tornano su una cartella già vista
    visited.add(disk);
    const entries = await readdir(disk, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      let real = join(disk, entry.name);
      const path = logical ? `${logical}/${entry.name}` : entry.name;
      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      if (entry.isSymbolicLink()) {
        const target = await realpath(real).catch(() => undefined);
        if (!target || !inside(root, target)) continue;
        const info = await stat(target).catch(() => undefined);
        isDir = !!info?.isDirectory();
        isFile = !!info?.isFile();
        real = target;
      }
      if (isDir && !skipDir(entry.name)) await walk(real, path);
      else if (isFile && RELEVANT.test(entry.name)) out.push({ path, disk: real });
    }
  };
  const { specRoot, roots } = await projectRoots(root);
  for (const start of roots) {
    const dir = join(root, ...(start ? start.split('/') : []));
    const real = await realpath(dir).catch(() => undefined);
    if (real && inside(root, real)) await walk(real, start);
  }
  return { specRoot, files: out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) };
}

/**
 * Testo di un file elencato da `listFiles`, in UTF-8 (ADR-006 D4): il BOM iniziale si toglie, le sequenze non valide
 * si sostituiscono e il file viene segnalato. Un file che non si legge non è un errore: resta con il codice dell'errore, che il client traduce.
 */
export async function readText(file: ListedFile): Promise<ProjectFile> {
  let bytes: Buffer;
  try {
    bytes = await readFile(file.disk);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? '';
    return { path: file.path, unreadable: code || (e as Error).message };
  }
  try {
    return { path: file.path, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { path: file.path, text: new TextDecoder('utf-8').decode(bytes), invalidEncoding: true };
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

/** Dove stanno i file dell'applicazione (ADR-001 D1), e da dove li si guarda. */
export interface OwnFolder {
  /** La cartella dei file, percorso reale: quella del repository, o quella che dà il nome al progetto. */
  home: string;
  /** `home` vista dalla cartella aperta: vuoto se coincidono, altrimenti `..`, `../..`. */
  prefix: string;
  /** La cartella aperta, percorso reale. */
  folder: string;
}

/**
 * Un file dell'applicazione (`OWN_FILE`) nella cartella `home`. Il nome si riconosce senza badare alle maiuscole: su
 * un disco che non le distingue, un `VisualSpec.layout` non trovato verrebbe sostituito dal primo salvataggio; se più
 * file differiscono solo per le maiuscole vale il nome esatto, poi il primo in ordine. Il file si nomina con `prefix`
 * (`../visualspec.layout`). Un collegamento simbolico vale solo se punta dentro la cartella aperta, come per i
 * documenti (ADR-002 D3): l'applicazione scrive attraverso di esso.
 */
export async function findOwnFile(place: OwnFolder, name: string): Promise<ListedFile | undefined> {
  const entries = await readdir(place.home, { withFileTypes: true }).catch(() => []);
  const lower = name.toLowerCase();
  const entry =
    entries.find((e) => e.name === name) ??
    entries
      .filter((e) => e.name.toLowerCase() === lower)
      .sort((a, b) => (a.name < b.name ? -1 : 1))[0];
  if (!entry) return undefined;
  const disk = join(place.home, entry.name);
  const real = entry.isSymbolicLink() ? await realpath(disk).catch(() => undefined) : disk;
  if (!real || (real !== disk && !inside(place.folder, real))) return undefined;
  if (!(await stat(real).catch(() => undefined))?.isFile()) return undefined;
  return { path: ownPath(place.prefix, entry.name), disk: real };
}

/** Il percorso con cui il progetto nomina un file della cartella del repository: `visualspec.layout`, `../visualspec.layout`. */
export const ownPath = (prefix: string, name: string) => (prefix ? `${prefix}/${name}` : name);
