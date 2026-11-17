import { stat } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { watch } from 'chokidar';
import { RELEVANT, skipDir } from './fs';

/** Attesa dopo l'ultimo evento: i cambiamenti ravvicinati (un `git checkout`) diventano un solo aggiornamento. */
export const QUIET = 200;
/** Intervallo del controllo periodico (`--poll`). */
const POLL_INTERVAL = 1000;

export interface WatchOptions {
  /** Controllo periodico invece degli eventi del sistema (ADR-008 D1). */
  poll: boolean;
  /** I percorsi cambiati, relativi al progetto e separati da `/`, dopo che i file sono rimasti fermi. */
  changed: (paths: string[]) => void;
  /** L'osservazione non funziona: il codice dell'errore del sistema, o il suo messaggio. */
  failed: (reason: string) => void;
}

/**
 * Osserva la cartella delle specifiche del progetto con chokidar (ADR-008 D1): `spec/` se esiste, altrimenti la
 * cartella del progetto, saltando le cartelle nascoste e `node_modules` come la lettura (format.md, sezione 1).
 * Restituisce la funzione che smette di osservare.
 */
export async function watchProject(
  folder: string,
  options: WatchOptions,
): Promise<() => Promise<void>> {
  const spec = join(folder, 'spec');
  const root = (await stat(spec).catch(() => undefined))?.isDirectory() ? spec : folder;
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const watcher = watch(root, {
    ignoreInitial: true,
    usePolling: options.poll,
    interval: POLL_INTERVAL,
    ignored: (path, stats) => {
      if (path === root) return false;
      const name = basename(path);
      if (stats?.isDirectory()) return skipDir(name);
      if (name.startsWith('.')) return true;
      // Senza `stats` non si sa ancora se è una cartella: si decide alla chiamata successiva.
      return !!stats?.isFile() && !RELEVANT.test(name);
    },
  });
  watcher.on('all', (_event, path) => {
    pending.add(relative(folder, path).split(sep).join('/'));
    clearTimeout(timer);
    timer = setTimeout(() => {
      const paths = [...pending];
      pending.clear();
      options.changed(paths);
    }, QUIET);
  });
  watcher.on('error', (e) => {
    const err = e as NodeJS.ErrnoException;
    options.failed(err.code ?? err.message);
  });
  await new Promise<void>((ok) => watcher.once('ready', () => ok()));
  return async () => {
    clearTimeout(timer);
    await watcher.close();
  };
}
