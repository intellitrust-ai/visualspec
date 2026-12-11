import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { listingRoots, type ProjectFile } from '@visualspec/core';

/**
 * File system adapter (ADR-002 D1): lists and reads the project's files for the core, which never touches the disk.
 * It never leaves the project folder (ADR-002 D3): a symbolic link counts only if it points inside the project.
 */

/** Files the core recognises (format-archcentric.md, section 1; ADR-012 D4): only these are listed. */
export const RELEVANT = /\.(md|mermaid)$/i;
/**
 * The application's files, `visualspec.layout` and `visualspec.settings` (ADR-001 D1; ADR-012 D4): they are not listed
 * with the documents, because they are in the project folder, which can be above the documents folder (`findOwnFile`).
 */
export const OWN_FILE = /^visualspec\.(layout|settings)$/i;
/** Skipped folders: hidden ones and dependencies (format-archcentric.md, section 1). */
export const skipDir = (name: string) => name.startsWith('.') || name === 'node_modules';

/** `child` is `root` or inside `root`. */
export const inside = (root: string, child: string) =>
  child === root || child.startsWith(root.endsWith(sep) ? root : root + sep);

/** A project file: the path the project sees it by and the file on disk, already checked. */
export interface ListedFile {
  /** Path relative to the project folder, separated by `/`; through links it is the link's. */
  path: string;
  /** Real path on disk, inside the project. */
  disk: string;
}

/**
 * The folders to list and watch, relative to the project (ADR-012 D4): the spec folder (`spec/` if it exists,
 * otherwise the project) and those of the formats, like `openspec/`, if they exist.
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
 * The project's files, in path order. Only the format folders are walked (`projectRoots`). A file or folder reached
 * through a symbolic link has the link's path, so it stays where the author put it (format-archcentric.md,
 * section 1).
 */
export async function listFiles(folder: string): Promise<ListedFile[]> {
  return (await listProject(folder)).files;
}

/**
 * The project's files (`listFiles`) and its spec folder: `spec` if the folder exists, even without documents
 * (format-archcentric.md, section 1). The core receives it as is, because the paths alone do not show it.
 */
export async function listProject(
  folder: string,
): Promise<{ specRoot: string; files: ListedFile[] }> {
  const root = await realpath(folder);
  const out: ListedFile[] = [];
  const visited = new Set<string>();

  /** `disk` is the real path of the folder, `logical` its path in the project. */
  const walk = async (disk: string, logical: string) => {
    if (visited.has(disk)) return; // links that lead back to a folder already seen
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
 * Text of a file listed by `listFiles`, in UTF-8 (ADR-006 D4): the leading BOM is removed, invalid sequences are
 * replaced and the file is reported. A file that cannot be read is not an error: it stays with the error code, which
 * the client translates.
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

/** The disk path of a project file; an error if it is outside the project, also through links. */
export async function safePath(folder: string, path: string): Promise<string> {
  const root = await realpath(folder);
  const target = join(root, ...path.split('/'));
  const real = await realpath(target);
  if (!inside(root, target) || !inside(root, real)) {
    throw new Error(`Path outside the project: ${path}`);
  }
  // A file reached through a link stays valid: the check is on the real path.
  if ((await lstat(real)).isDirectory()) throw new Error(`Not a file: ${path}`);
  return real;
}

/** Where the application's files are (ADR-001 D1), and where they are seen from. */
export interface OwnFolder {
  /** The folder of the files, real path: the project folder, the one the user opened. */
  home: string;
  /** `home` as seen from the folder the documents are read from: empty if they coincide, otherwise `..`, `../..`. */
  prefix: string;
  /** The folder the documents are read from, real path. */
  folder: string;
}

/**
 * An application file (`OWN_FILE`) in folder `home`. The name is recognised case-insensitively: on a disk that does
 * not distinguish case, a `VisualSpec.layout` not found would be replaced by the first save; if several files differ
 * only in case the exact name counts, then the first in order. The file is named with `prefix`
 * (`../visualspec.layout`). A symbolic link counts only if it points inside `folder`, as for the documents
 * (ADR-002 D3): the application writes through it.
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

/** The path by which the project names a file of the project folder: `visualspec.layout`, `../visualspec.layout`. */
export const ownPath = (prefix: string, name: string) => (prefix ? `${prefix}/${name}` : name);
