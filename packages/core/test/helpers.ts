import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { ProjectFile } from '../src';

/** All the files of a folder, with paths relative to `root` as the server will provide them. */
export function projectFiles(root: string, dir = root): ProjectFile[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : projectFiles(root, p);
    const path = relative(root, p).split('\\').join('/');
    return [{ path, text: /\.(md|mermaid)$/i.test(name) ? readFileSync(p, 'utf8') : undefined }];
  });
}

/** Root of the VisualSpec repository. */
export const repoRoot = new URL('../../../', import.meta.url).pathname;
