import { realpath, stat } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { rootFolders } from '@visualspec/core';
import { watch } from 'chokidar';
import { OWN_FILE, RELEVANT, skipDir } from './fs';

/** Attesa dopo l'ultimo evento: i cambiamenti ravvicinati (un `git checkout`) diventano un solo aggiornamento. */
export const QUIET = 200;
/** Intervallo del controllo periodico (`--poll`). */
const POLL_INTERVAL = 1000;

export interface WatchOptions {
  /**
   * La cartella di `visualspec.layout` e `visualspec.settings` (ADR-001 D1), che può stare sopra quella aperta: se ne
   * osservano solo quei due file. Senza, la cartella aperta.
   */
  home?: string;
  /** Controllo periodico invece degli eventi del sistema (ADR-008 D1). */
  poll: boolean;
  /** I percorsi cambiati, relativi al progetto e separati da `/`, dopo che i file sono rimasti fermi. */
  changed: (paths: string[]) => void;
  /** L'osservazione non funziona: il codice dell'errore del sistema, o il suo messaggio. */
  failed: (reason: string) => void;
}

/**
 * Osserva le cartelle dei documenti del progetto con chokidar (ADR-008 D1; ADR-012 D4): se c'è `spec/`, quella e le
 * cartelle dei formati (`openspec/`), anche se compaiono dopo; altrimenti tutta la cartella del progetto. Salta le
 * cartelle nascoste e `node_modules` come la lettura (format-archcentric.md, sezione 1). A parte osserva i file
 * dell'applicazione nella cartella del repository (`home`), senza scendere nelle sue cartelle; i loro percorsi sono
 * relativi alla cartella aperta (`../visualspec.layout`). Restituisce la funzione che smette di osservare.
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
      // In cima al progetto, con `spec/`, solo le cartelle che possono contenere documenti, e i file dell'applicazione
      // rimasti lì, per il loro avviso (`file-ignorato`).
      if (!all && !relative(folder, path).includes(sep)) {
        if (OWN_FILE.test(name) && !stats?.isDirectory()) return false;
        return !(stats?.isDirectory() && tops.has(name)) && !!stats;
      }
      if (stats?.isDirectory()) return skipDir(name);
      if (name.startsWith('.')) return true;
      // Senza `stats` non si sa ancora se è una cartella: si decide alla chiamata successiva. I file dell'applicazione
      // rimasti tra i documenti contano per il loro avviso (`file-ignorato`).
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
  // `home` è un percorso reale: i suoi file si nominano dalla cartella aperta reale, come fa il progetto.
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
  // Un osservatore che non parte segnala l'errore (`failed`) e non blocca l'apertura del progetto.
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
