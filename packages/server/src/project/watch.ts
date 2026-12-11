import { realpath, stat } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { rootFolders } from '@visualspec/core';
import { watch } from 'chokidar';
import { OWN_FILE, RELEVANT, skipDir } from './fs';

/** Wait after the last event: close changes (a `git checkout`) become a single refresh. */
export const QUIET = 200;
/** Interval of the periodic check (`--poll`). */
const POLL_INTERVAL = 1000;

export interface WatchOptions {
  /**
   * The folder of `visualspec.layout` and `visualspec.settings` (ADR-001 D1), which can be above the one read: only
   * those two files are watched there. Without it, the folder read.
   */
  home?: string;
  /** Periodic checks instead of the system's events (ADR-008 D1). */
  poll: boolean;
  /** The changed paths, relative to the project and separated by `/`, after the files stayed still. */
  changed: (paths: string[]) => void;
  /** Watching does not work: the system error code, or its message. */
  failed: (reason: string) => void;
}

/**
 * Watches the project's documents folders with chokidar (ADR-008 D1; ADR-012 D4): if there is `spec/`, that and the
 * format folders (`openspec/`), also if they appear later; otherwise the whole project folder. It skips hidden folders
 * and `node_modules` like reading does (format-archcentric.md, section 1). Separately it watches the application
 * files in the project folder (`home`), without going into its folders; their paths are relative to the folder read
 * (`../visualspec.layout`). Returns the function that stops watching.
 */
export async function watchProject(
  folder: string,
  options: WatchOptions,
): Promise<() => Promise<void>> {
  const all = !(await stat(join(folder, 'spec')).catch(() => undefined))?.isDirectory();
  const tops = new Set(rootFolders());
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const watcher = watch(folder, {
    ignoreInitial: true,
    usePolling: options.poll,
    interval: POLL_INTERVAL,
    ignored: (path, stats) => {
      if (path === folder) return false;
      const name = basename(path);
      // At the top of the project, with `spec/`, only the folders that can hold documents, and the application files
      // left there, for their warning (`ignored-file`).
      if (!all && !relative(folder, path).includes(sep)) {
        if (OWN_FILE.test(name) && !stats?.isDirectory()) return false;
        return !(stats?.isDirectory() && tops.has(name)) && !!stats;
      }
      if (stats?.isDirectory()) return skipDir(name);
      if (name.startsWith('.')) return true;
      // Without `stats` it is not yet known whether it is a folder: it is decided at the next call. The application
      // files left among the documents count for their warning (`ignored-file`).
      return !!stats?.isFile() && !RELEVANT.test(name) && !OWN_FILE.test(name);
    },
  });
  const home = options.home ?? folder;
  const own = watch(home, {
    ignoreInitial: true,
    usePolling: options.poll,
    interval: POLL_INTERVAL,
    depth: 0,
    ignored: (path) => path !== home && !OWN_FILE.test(basename(path)),
  });
  // `home` is a real path: its files are named from the real folder read, as the project does.
  const real = await realpath(folder).catch(() => folder);
  for (const w of [watcher, own]) {
    w.on('all', (_event, path) => {
      pending.add(
        relative(w === own ? real : folder, path)
          .split(sep)
          .join('/'),
      );
      clearTimeout(timer);
      timer = setTimeout(() => {
        const paths = [...pending];
        pending.clear();
        options.changed(paths);
      }, QUIET);
    });
    w.on('error', (e) => {
      const err = e as NodeJS.ErrnoException;
      options.failed(err.code ?? err.message);
    });
  }
  // A watcher that does not start reports the error (`failed`) and does not block the opening of the project.
  await Promise.all(
    [watcher, own].map(
      (w) =>
        new Promise<void>((ok) => {
          w.once('ready', () => ok());
          w.once('error', () => ok());
        }),
    ),
  );
  return async () => {
    clearTimeout(timer);
    await Promise.all([watcher.close(), own.close()]);
  };
}
