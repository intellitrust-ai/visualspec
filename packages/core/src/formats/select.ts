// The choice of the project's format (ADR-012 D4): the folders to list, detection, the settings file and the adapter
// that reads the project.

import type { FormatId, FormatInfo, ProjectFormat } from '@visualspec/protocol';
import type { Parsed } from '../kit/parse';
import type { Warning } from '../model/types';
import type { Certainty, FormatAdapter } from './adapter';
import { ADAPTERS } from './index';

/** The spec folder (format-archcentric.md, section 1): `spec` if the project has it, otherwise the project. */
export const specRootOf = (paths: readonly string[]): string =>
  paths.some((p) => p.startsWith('spec/')) ? 'spec' : '';

/** The folders at the top of the project, as seen from its file paths: the `has` of `FormatAdapter.root`. */
export const topFolders =
  (paths: readonly string[]) =>
  (folder: string): boolean =>
    paths.some((p) => p.startsWith(`${folder}/`));

/** The path relative to the `root` folder (`''` is the project), or `undefined` if the file is not inside it. */
export function underRoot(path: string, root: string): string | undefined {
  const rel = root ? (path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined) : path;
  if (rel === undefined) return undefined;
  // Hidden folders and files and dependencies stay out (format-archcentric.md, section 1).
  return rel.split('/').some((p) => p.startsWith('.') || p === 'node_modules') ? undefined : rel;
}

/**
 * The folders to list and watch, relative to the project (ADR-012 D4): the spec folder and those of all the adapters,
 * not only the project's, because detection looks at all of them. `folders` are the folders at the top of the
 * project; a folder inside another already listed is not repeated.
 */
export function listingRoots(
  folders: readonly string[],
  adapters: readonly FormatAdapter[] = ADAPTERS,
): { specRoot: string; roots: string[] } {
  const specRoot = folders.includes('spec') ? 'spec' : '';
  const roots = [specRoot];
  for (const a of adapters) {
    const root = a.root(specRoot, (f) => folders.includes(f));
    const top = root.split('/')[0]!;
    if (roots.some((r) => r === '' || root === r || root.startsWith(`${r}/`))) continue;
    if (folders.includes(top)) roots.push(root);
  }
  return { specRoot, roots };
}

/**
 * The folders at the top of the project that can hold documents: `spec` and the first folder of each adapter.
 * Watching the project folder goes down only into these (ADR-008).
 */
export const rootFolders = (adapters: readonly FormatAdapter[] = ADAPTERS): string[] => [
  ...new Set([
    'spec',
    ...adapters.map((a) => a.root('spec', () => true).split('/')[0]!).filter(Boolean),
  ]),
];

// ---------- The settings file (ADR-012 D4)

export const SETTINGS_FILE = 'visualspec.settings';

/** The project settings (ADR-012 D4). */
export interface ProjectSettings {
  /** The format chosen by the user. */
  format?: FormatId;
  /**
   * The documents folder, relative to the project folder, chosen by the user when none is recognised in the project
   * folder (`docs/specs`, or `.` for the folder itself): opening the project folder reads the documents of this one
   * (ADR-012 D4).
   */
  folder?: string;
}

/**
 * The settings read from `visualspec.settings`: the chosen format and the documents folder. A file that is not JSON
 * in the form `{ "format": "<format>", "folder": "<folder>" }` produces a warning and names nothing; other keys are
 * ignored, except `formats`, the form with one format per category, which is invalid. A folder that is not a relative
 * path inside the project (`/x`, `../x`, `a//b`) counts as absent, with the warning.
 */
export function parseSettings(
  text: string,
  path: string,
): ProjectSettings & { warnings: Warning[] } {
  const warning: Warning = { kind: 'invalid-settings', params: {}, path };
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { warnings: [warning] };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data))
    return { warnings: [warning] };
  if ('formats' in data) return { warnings: [warning] };
  const { format, folder } = data as { format?: unknown; folder?: unknown };
  if (format !== undefined && typeof format !== 'string') return { warnings: [warning] };
  const out: ProjectSettings & { warnings: Warning[] } = {
    ...(format !== undefined ? { format } : {}),
    warnings: [],
  };
  if (folder === undefined) return out;
  if (typeof folder === 'string' && validFolder(folder)) out.folder = folder;
  else out.warnings.push(warning);
  return out;
}

/** A relative path inside the project, with `/`: `.` (the project itself), or no empty, `.` or `..` part. */
const validFolder = (folder: string) =>
  folder === '.' ||
  folder.split('/').every((p) => p !== '' && p !== '.' && p !== '..' && !p.includes('\\'));

/** The text of `visualspec.settings`: complete and deterministic, with the keys always in the same order. */
export const serializeSettings = (settings: ProjectSettings): string =>
  `${JSON.stringify(
    {
      ...(settings.format !== undefined ? { format: settings.format } : {}),
      ...(settings.folder !== undefined ? { folder: settings.folder } : {}),
    },
    null,
    2,
  )}\n`;

// ---------- Detection (ADR-012 D4)

/** The project files for detection: the paths and the structure of the read documents. */
export interface DetectFiles {
  paths: readonly string[];
  /** The structure of a document (path relative to the project); `undefined` if it is not a text that was read. */
  parse(path: string): Parsed | undefined;
}

export interface DetectOptions {
  /** The format of `visualspec.settings`, if the file names one. */
  settings?: FormatId;
  /**
   * The format in use before a refresh (ADR-008): a new candidate does not replace it, but produces a warning, and
   * several candidates do not make the client ask.
   */
  current?: Pick<ProjectFormat, 'id' | 'source'>;
  adapters?: readonly FormatAdapter[];
  /**
   * The spec folder, if whoever lists the files knows it: `spec` if the folder exists, even without documents
   * (format-archcentric.md, section 1). Without it, it is derived from the paths (`specRootOf`).
   */
  specRoot?: string;
  /**
   * The path of `visualspec.settings` as the project shows it, for its warnings: the file is in the project folder
   * (ADR-001 D1), which can be above the documents folder (`../visualspec.settings`).
   */
  settingsFile?: string;
}

/** The result of detection: the project's format and its adapter. */
export interface Detection {
  specRoot: string;
  format: Omit<ProjectFormat, 'available'>;
  /** The project's adapter; `undefined` if the project waits for the user to choose (`format.choose`). */
  adapter: FormatAdapter | undefined;
  warnings: Warning[];
}

const info = (a: FormatAdapter): FormatInfo => ({ id: a.id, name: a.name });

/** The formats the application can read, in the order they are offered (ADR-015 D2). */
export const availableFormats = (adapters: readonly FormatAdapter[] = ADAPTERS): FormatInfo[] =>
  adapters.map(info);

/** The adapter of a format; `undefined` if the format is unknown. */
export const adapterById = (
  id: FormatId | undefined,
  adapters: readonly FormatAdapter[] = ADAPTERS,
): FormatAdapter | undefined => adapters.find((a) => a.id === id);

/**
 * Decides the project's format (ADR-012 D4): the one in the settings, if known; otherwise, during a refresh, the one
 * in use; otherwise the only candidate, that is the only certain adapter or, if there are none, the only possible
 * one. With several candidates and no choice the project waits for the user (`choose`). Without candidates the first
 * adapter applies.
 */
export function detectFormat(files: DetectFiles, options: DetectOptions = {}): Detection {
  const adapters = options.adapters ?? ADAPTERS;
  const specRoot = options.specRoot ?? specRootOf(files.paths);
  const warnings: Warning[] = [];

  const evidence = new Map<string, Certainty | undefined>();
  const has = topFolders(files.paths);
  for (const a of adapters) {
    const root = a.root(specRoot, has);
    const own = new Map<string, string>();
    for (const p of files.paths) {
      const rel = underRoot(p, root);
      if (rel !== undefined) own.set(rel, p);
    }
    const parse = (rel: string) => (own.has(rel) ? files.parse(own.get(rel)!) : undefined);
    try {
      evidence.set(a.id, a.detect({ root, paths: [...own.keys()], parse }));
    } catch {
      // A detection that fails detects nothing: the project opens anyway (Requirement 14).
      evidence.set(a.id, undefined);
    }
  }

  const certain = adapters.filter((a) => evidence.get(a.id) === 'certain');
  const possible = adapters.filter((a) => evidence.get(a.id) === 'possible');
  const candidates = (certain.length ? certain : possible).map((a) => a.id);
  const known = (id: string | undefined) => !!adapterById(id, adapters);
  const { settings, current } = options;
  const format: Omit<ProjectFormat, 'available'> = { candidates, choose: false, choices: [] };

  if (settings !== undefined && !known(settings)) {
    warnings.push({
      kind: 'invalid-settings',
      params: { format: settings },
      path: options.settingsFile ?? SETTINGS_FILE,
    });
  }
  if (known(settings)) {
    format.id = settings;
    format.source = 'settings';
    if (candidates.length && !candidates.includes(settings!)) {
      warnings.push({
        kind: 'format-mismatch',
        params: { format: settings!, saved: true, candidates },
        path: '',
      });
    }
  } else if (
    current?.id &&
    known(current.id) &&
    (current.source !== 'default' || candidates.length > 1)
  ) {
    format.id = current.id;
    format.source = current.source ?? 'detection';
    if (candidates.some((x) => x !== current.id)) {
      warnings.push({
        kind: 'format-mismatch',
        params: { format: current.id, saved: false, candidates },
        path: '',
      });
    }
  } else if (candidates.length === 1) {
    format.id = candidates[0]!;
    format.source = 'detection';
  } else if (candidates.length > 1) {
    format.choose = true;
  } else if (adapters[0]) {
    format.id = adapters[0].id;
    format.source = 'default';
  }

  // The formats to offer: with `choose` the candidates; for the command that changes the format, the one in use and
  // every format that recognises something in the project. The first is the one in use.
  const chosen = format.id && format.source !== 'default' ? [format.id] : [];
  const detected = adapters.filter((a) => evidence.get(a.id)).map((a) => a.id);
  format.choices = format.choose ? candidates : [...new Set([...chosen, ...detected])];

  return { specRoot, format, adapter: adapterById(format.id, adapters), warnings };
}
