import type { Certainty } from '@visualspec/protocol';
import type { DetectInput } from '../adapter';
import type { ChangeFolder, OsClaim, OsType } from './types';

/** The format folder at the top of the project (ADR-014 D1). */
export const ROOT = 'openspec';

/**
 * The format folder (ADR-014 D1): `openspec/` if the project has it, or if it has a spec folder; otherwise the
 * project itself, opened from the `openspec/` folder, as the architecture-centric format opens from the spec folder.
 */
export const root = (specRoot: string, has: (folder: string) => boolean): string =>
  has(ROOT) || specRoot ? ROOT : '';

/** The format folder for the path of one of its files, relative to the project: the rule of `root`. */
export const rootOfPath = (path: string): string => (path.startsWith(`${ROOT}/`) ? ROOT : '');

/** The path relative to the format folder, if it is inside it. */
export const insideRoot = (path: string, root: string): string | undefined =>
  !root ? path : path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined;

const ARCHIVED = /^(\d{4}-\d{2}-\d{2})-(.+)$/;

/** The files of a change in the default schema (ADR-014 D8), besides the deltas. */
const CHANGE_FILES: ReadonlyMap<string, OsType> = new Map([
  ['proposal.md', 'proposal'],
  ['design.md', 'design'],
  ['tasks.md', 'tasks'],
]);

/**
 * Detection (ADR-014 D1): certain if `openspec/` holds `specs/` or `changes/`, a folder no other known format uses.
 * Opened from the `openspec/` folder, the folder name is not there: it needs a document of the format, a capability
 * spec or a change file.
 */
export function detect(input: DetectInput): Certainty | undefined {
  const found = input.root
    ? input.paths.some((p) => p.startsWith('specs/') || p.startsWith('changes/'))
    : input.paths.some((p) => claim(p) !== undefined);
  return found ? 'certain' : undefined;
}

/**
 * The format's files (ADR-014 D1), from the path relative to `openspec/`: the capability specs in `specs/`, and the
 * proposal, design, tasks and deltas of the changes in `changes/`, in progress or archived. Other files under
 * `openspec/` are just markdown documents.
 */
export function claim(relative: string): Omit<OsClaim, 'path' | 'format'> | undefined {
  const parts = relative.split('/');
  if (!relative.toLowerCase().endsWith('.md')) return undefined;

  if (parts[0] === 'specs') {
    const capability = parts.slice(1, -1).join('/');
    if (!capability || parts[parts.length - 1] !== 'spec.md') return undefined;
    return { kind: 'document', type: 'capability', capability };
  }
  if (parts[0] !== 'changes') return undefined;
  const archived = parts[1] === 'archive';
  const folder = archived ? parts[2] : parts[1];
  const inner = parts.slice(archived ? 3 : 2);
  if (!folder || !inner.length) return undefined;
  const dated = archived ? ARCHIVED.exec(folder) : null;
  const change: ChangeFolder = {
    name: dated ? dated[2]! : folder,
    folder,
    archived,
    ...(dated ? { date: dated[1]! } : {}),
  };
  const base = { kind: 'document', change } as const;
  if (inner.length === 1) {
    const type = CHANGE_FILES.get(inner[0]!);
    return type ? { ...base, type } : undefined;
  }
  const capability = inner.slice(1, -1).join('/');
  if (inner[0] !== 'specs' || !capability || inner[inner.length - 1] !== 'spec.md')
    return undefined;
  return { ...base, type: 'delta', capability };
}

/** The key of a change's folder: two folders with the same change name are duplicates. */
export const folderKey = (c: ChangeFolder) => `${c.archived ? 'archive/' : ''}${c.folder}`;
