import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { ProjectFile } from '../src';

/** Tutti i file di una cartella, con i percorsi relativi a `root` come li fornirà il server. */
export function projectFiles(root: string, dir = root): ProjectFile[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : projectFiles(root, p);
    const path = relative(root, p).split('\\').join('/');
    return [{ path, text: /\.(md|mermaid)$/i.test(name) ? readFileSync(p, 'utf8') : undefined }];
  });
}

/** Radice del repository VisualSpec. */
export const repoRoot = new URL('../../../', import.meta.url).pathname;
