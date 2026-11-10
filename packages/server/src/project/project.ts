import { stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import {
  readProject,
  resolveProject,
  type ProjectFile,
  type ResolvedProject,
} from '@visualspec/core';
import { listFiles, readText } from './fs';

/**
 * Il progetto aperto (Requisito 7): il testo dei documenti e il progetto risolto, tenuti in memoria (ADR-006 D3).
 * La lettura e la risoluzione sono del nucleo; qui ci sono solo i file.
 */
export class Project {
  private constructor(
    /** Percorso assoluto della cartella del progetto. */
    readonly folder: string,
    /** Testo dei documenti markdown, per percorso relativo. */
    private readonly texts: Map<string, string>,
    readonly resolved: ResolvedProject,
  ) {}

  get name() {
    return basename(this.folder);
  }

  /** Apre il progetto in una cartella: elenca i file, legge i documenti, risolve. */
  static async open(folder: string): Promise<Project> {
    const path = resolve(folder);
    const info = await stat(path).catch(() => undefined);
    if (!info?.isDirectory()) throw new ProjectError(`Non è una cartella: ${path}`);
    const listed = await listFiles(path);
    const files = await mapLimited(listed, READ_CONCURRENCY, (f) =>
      f.path.toLowerCase().endsWith('.md')
        ? readText(f)
        : Promise.resolve<ProjectFile>({ path: f.path }),
    );
    const texts = new Map(files.flatMap((f) => (f.text !== undefined ? [[f.path, f.text]] : [])));
    return new Project(path, texts, resolveProject(readProject(files)));
  }

  /** Testo di un documento markdown del progetto, come è stato letto. */
  text(path: string): string | undefined {
    return this.texts.get(path);
  }
}

/** Letture contemporanee all'apertura: abbastanza per non aspettare il disco, poche per non esaurire i descrittori. */
const READ_CONCURRENCY = 32;

/** `fn` su ogni elemento, con al più `limit` chiamate in corso; i risultati nell'ordine degli elementi. */
async function mapLimited<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Un errore da mostrare all'utente, non un errore interno. */
export class ProjectError extends Error {}
