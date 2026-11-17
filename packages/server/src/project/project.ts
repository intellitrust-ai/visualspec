import { realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import {
  emptyLayout,
  layoutOrphans,
  parseLayout,
  readProject,
  resolveProject,
  serializeLayout,
  type LayoutFile,
  type ProjectFile,
  type ResolvedProject,
} from '@visualspec/core';
import { inside, listFiles, readText, safePath } from './fs';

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
    /** Il layout salvato (ADR-001), modificato in memoria subito e scritto sul disco poco dopo. */
    private layoutFile: LayoutFile,
    /**
     * Il motivo per cui `visualspec.layout` esiste ma non si è potuto leggere (es. `EACCES`): il layout resta in sola
     * lettura, perché scriverlo sostituirebbe il file dell'utente con le sole modifiche di questa sessione.
     */
    readonly layoutUnreadable?: string,
  ) {}

  /** I progetti con scritture del layout in attesa o in corso, anche se nel frattempo se n'è aperto un altro. */
  private static readonly unsaved = new Set<Project>();

  /** Scrive le modifiche del layout in attesa di tutti i progetti: prima di chiudere, o di aprire un progetto. */
  static async flushAll(): Promise<void> {
    await Promise.all([...Project.unsaved].map((p) => p.flush()));
  }

  get layout(): LayoutFile {
    return this.layoutFile;
  }

  private orphanCount: number | undefined;

  /**
   * Il numero delle voci orfane del layout (Requisito 5.1; ADR-001 D4). Per contarle si proietta ogni vista salvata,
   * quindi il numero si calcola quando serve e si ricorda finché il layout non cambia (`changeLayout`); quando il
   * progetto risolto potrà cambiare (aggiornamento automatico, ADR-008), andrà dimenticato anche allora.
   */
  get layoutOrphans(): number {
    return (this.orphanCount ??= layoutOrphans(this.layoutFile, this.resolved).length);
  }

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
    const resolved = resolveProject(readProject(files));
    // Il file si riconosce senza badare alle maiuscole, come nel nucleo: su un disco che non le distingue, un file
    // `VisualSpec.layout` non trovato verrebbe sostituito dal primo salvataggio.
    const expected = layoutPathOf(resolved.read.specRoot).toLowerCase();
    const listedLayout = listed.find((f) => f.path.toLowerCase() === expected);
    const layoutPath = listedLayout?.path ?? layoutPathOf(resolved.read.specRoot);
    const read = listedLayout && (await readText(listedLayout));
    if (read?.unreadable !== undefined) {
      const layout = emptyLayout(layoutPath);
      layout.warnings.push({
        kind: 'file-non-leggibile',
        params: { reason: read.unreadable },
        path: layoutPath,
      });
      return new Project(path, texts, resolved, layout, read.unreadable);
    }
    const layout =
      read?.text === undefined ? emptyLayout(layoutPath) : parseLayout(read.text, layoutPath);
    return new Project(path, texts, resolved, layout);
  }

  /** Testo di un documento markdown del progetto, come è stato letto. */
  text(path: string): string | undefined {
    return this.texts.get(path);
  }

  private pending: Promise<void> | undefined;
  private writing: Promise<void> = Promise.resolve();

  /**
   * Modifica il layout e lo salva (ADR-001 D3). La modifica vale subito per le richieste successive; la scrittura
   * avviene poco dopo, una sola per le modifiche ravvicinate, e la promessa si risolve quando il file è scritto.
   */
  changeLayout<T>(change: (layout: LayoutFile) => T): { result: T; saved: Promise<void> } {
    if (this.layoutUnreadable !== undefined) throw new LayoutUnreadableError(this.layoutUnreadable);
    Project.unsaved.add(this);
    // La modifica vale solo in memoria: il testo si ricava una volta, alla scrittura, non a ogni richiesta.
    const result = change(this.layoutFile);
    this.orphanCount = undefined;
    return { result, saved: (this.pending ??= this.scheduleWrite()) };
  }

  /** Scrive subito le modifiche in attesa, ad esempio prima di chiudere il programma. */
  async flush(): Promise<void> {
    await this.pending?.catch(() => {});
    await this.writing.catch(() => {});
  }

  private scheduleWrite(): Promise<void> {
    return new Promise<void>((ok) => setTimeout(ok, WRITE_DELAY)).then(() => {
      this.pending = undefined;
      // Una scrittura alla volta, nell'ordine delle modifiche.
      const text = serializeLayout(this.layoutFile);
      const write = this.writing
        .catch(() => {})
        .then(() => this.write(text))
        .then(() => {
          // Il file è riordinato: gli avvisi delle righe conservate si rileggono dal testo scritto, così indicano le
          // righe giuste; quelli delle voci ripetute spariscono, perché nel testo non ci sono più.
          this.layoutFile.warnings = parseLayout(text, this.layoutFile.path).warnings;
        });
      this.writing = write;
      void write
        .catch(() => {})
        .then(() => {
          if (!this.pending && this.writing === write) Project.unsaved.delete(this);
        });
      return write;
    });
  }

  /** Scrive il file in modo atomico: un file temporaneo accanto, poi la sostituzione. */
  private async write(text: string): Promise<void> {
    const target = await this.layoutDiskPath();
    const temp = join(dirname(target), `.visualspec.layout.${process.pid}.tmp`);
    try {
      await writeFile(temp, text, 'utf8');
      await rename(temp, target);
    } catch (e) {
      await unlink(temp).catch(() => {});
      throw e;
    }
  }

  /** Il file sul disco: quello che esiste già (anche tramite un collegamento interno), oppure uno nuovo. */
  private async layoutDiskPath(): Promise<string> {
    const existing = await safePath(this.folder, this.layoutFile.path).catch(() => undefined);
    if (existing) return existing;
    const root = await realpath(this.folder);
    const target = join(root, ...this.layoutFile.path.split('/'));
    if (!inside(root, target))
      throw new Error(`Percorso fuori dal progetto: ${this.layoutFile.path}`);
    return target;
  }
}

/** Attesa prima di scrivere il layout: le modifiche ravvicinate finiscono in una sola scrittura (ADR-001 D3). */
const WRITE_DELAY = 200;

/** `visualspec.layout` nella cartella delle specifiche (ADR-001 D1). */
const layoutPathOf = (specRoot: string) =>
  specRoot ? `${specRoot}/visualspec.layout` : 'visualspec.layout';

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

/** Il layout non si può modificare: il file esiste ma non si è potuto leggere; `code` è il motivo (es. `EACCES`). */
export class LayoutUnreadableError extends Error {
  constructor(readonly code: string) {
    super(`visualspec.layout non leggibile: ${code}`);
  }
}
