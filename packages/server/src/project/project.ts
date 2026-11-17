import { createHash } from 'node:crypto';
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
import type { Warning } from '@visualspec/protocol';
import { inside, listFiles, readText, safePath, type ListedFile } from './fs';

/** Cosa ha cambiato un aggiornamento dal disco (ADR-008 D1). */
export interface Refresh {
  /** I documenti creati, modificati o eliminati, relativi al progetto; vuoto se nessuno è cambiato davvero. */
  documents: string[];
  /** Il layout è cambiato da fuori (non per una scrittura dell'applicazione). */
  layout: boolean;
}

/**
 * Il progetto aperto (Requisito 7): il testo dei documenti e il progetto risolto, tenuti in memoria (ADR-006 D3).
 * La lettura e la risoluzione sono del nucleo; qui ci sono solo i file.
 */
export class Project {
  private constructor(
    /** Percorso assoluto della cartella del progetto. */
    readonly folder: string,
    /** I file del progetto come sono stati letti, per percorso relativo: testo dei markdown, errori di lettura. */
    private files: Map<string, ProjectFile>,
    private resolvedProject: ResolvedProject,
    /** Il layout salvato (ADR-001), modificato in memoria subito e scritto sul disco poco dopo. */
    private layoutFile: LayoutFile,
    private unreadableLayout?: string,
  ) {}

  /** Il progetto risolto; cambia quando i documenti cambiano sul disco (ADR-008 D1). */
  get resolved(): ResolvedProject {
    return this.resolvedProject;
  }

  /**
   * Il motivo per cui `visualspec.layout` esiste ma non si è potuto leggere (es. `EACCES`): il layout resta in sola
   * lettura, perché scriverlo sostituirebbe il file dell'utente con le sole modifiche di questa sessione.
   */
  get layoutUnreadable(): string | undefined {
    return this.unreadableLayout;
  }

  /** Avvisi che non vengono dai documenti: osservazione della cartella non riuscita (ADR-008 D1). */
  watchWarnings: Warning[] = [];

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
   * quindi il numero si calcola quando serve e si ricorda finché non cambiano il layout (`changeLayout`) o i
   * documenti (`refresh`).
   */
  get layoutOrphans(): number {
    return (this.orphanCount ??= layoutOrphans(this.layoutFile, this.resolvedProject).length);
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
    const read = await mapLimited(listed, READ_CONCURRENCY, readListed);
    const files = new Map(read.map((f) => [f.path, f]));
    const resolved = resolveProject(readProject(read));
    const layout = await readLayout(listed, resolved.read.specRoot);
    return new Project(path, files, resolved, layout.file, layout.unreadable);
  }

  /** Testo di un documento markdown del progetto, come è stato letto. */
  text(path: string): string | undefined {
    return this.files.get(path)?.text;
  }

  private refreshing: Promise<unknown> = Promise.resolve();

  /**
   * Aggiorna il progetto dopo cambiamenti sul disco (ADR-008 D1): rielenca i file, rilegge solo quelli indicati e quelli
   * nuovi, e risolve di nuovo se un documento è cambiato davvero. Il layout si rilegge se è cambiato da fuori: una
   * scrittura dell'applicazione si riconosce dall'impronta del contenuto (D2). Un aggiornamento alla volta.
   */
  refresh(paths: Iterable<string>): Promise<Refresh> {
    const changed = new Set(paths);
    const next = this.refreshing.catch(() => {}).then(() => this.applyRefresh(changed));
    this.refreshing = next;
    return next;
  }

  private async applyRefresh(changed: Set<string>): Promise<Refresh> {
    const listed = await listFiles(this.folder);
    const read = await mapLimited(listed, READ_CONCURRENCY, (f) => {
      const known = this.files.get(f.path);
      return known && !changed.has(f.path) ? Promise.resolve(known) : readListed(f);
    });
    const documents = new Set<string>();
    const next = new Map(read.map((f) => [f.path, f]));
    // Il file di layout non è un documento: i suoi cambiamenti si guardano a parte (`readChangedLayout`).
    for (const f of read) {
      const before = this.files.get(f.path);
      if (!isLayout(f.path) && (!before || !sameFile(before, f))) documents.add(f.path);
    }
    for (const path of this.files.keys())
      if (!isLayout(path) && !next.has(path)) documents.add(path);

    const resolved = documents.size ? resolveProject(readProject(read)) : this.resolvedProject;
    const layout = await this.readChangedLayout(listed, resolved.read.specRoot, changed);

    // Da qui in poi nessuna attesa: le richieste vedono il progetto vecchio o quello nuovo, mai uno a metà.
    this.files = next;
    this.resolvedProject = resolved;
    if (layout) {
      this.layoutFile = layout.file;
      this.unreadableLayout = layout.unreadable;
    }
    if (documents.size || layout) this.orphanCount = undefined;
    return { documents: [...documents].sort(), layout: !!layout };
  }

  /**
   * Il layout riletto, se è cambiato da fuori: il file è tra quelli cambiati (o è comparso, o sparito, o la cartella
   * delle specifiche è cambiata) e il suo contenuto non è quello scritto dall'applicazione (ADR-008 D2).
   */
  private async readChangedLayout(
    listed: ListedFile[],
    specRoot: string,
    changed: Set<string>,
  ): Promise<{ file: LayoutFile; unreadable?: string } | undefined> {
    const expected = layoutPathOf(specRoot).toLowerCase();
    const found = listed.find((f) => f.path.toLowerCase() === expected);
    const current = this.layoutFile.path;
    const touched =
      [...changed].some((p) => p.toLowerCase() === current.toLowerCase()) ||
      (found?.path ?? layoutPathOf(specRoot)) !== current;
    if (!touched) return undefined;
    if (!found) {
      // Eliminato da fuori: senza file il layout è vuoto, come all'apertura.
      if (!this.layoutFile.views.size && this.unreadableLayout === undefined) return undefined;
      return { file: emptyLayout(layoutPathOf(specRoot)) };
    }
    const text = await readText(found);
    if (
      text.text !== undefined &&
      !text.invalidEncoding &&
      this.written.get(found.path)?.includes(hash(text.text))
    )
      return undefined;
    return layoutOf(found.path, text);
  }

  /**
   * Impronte degli ultimi contenuti scritti dall'applicazione, per file (ADR-008 D2). Non basta l'ultima: con due
   * scritture ravvicinate l'evento della prima può arrivare dopo la seconda, e il file letto allora può essere l'uno o
   * l'altro; entrambi sono nostri, e il layout in memoria è già il più recente.
   */
  private readonly written = new Map<string, string[]>();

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
      const file = this.layoutFile;
      const text = serializeLayout(file);
      const write = this.writing
        .catch(() => {})
        .then(() => this.write(text))
        .then(() => {
          // Il file è riordinato: gli avvisi delle righe conservate si rileggono dal testo scritto, così indicano le
          // righe giuste; quelli delle voci ripetute spariscono, perché nel testo non ci sono più.
          file.warnings = parseLayout(text, file.path).warnings;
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
    // Prima della scrittura: l'osservatore può segnalare il file appena sostituito, anche prima che la promessa finisca.
    const recent = this.written.get(this.layoutFile.path) ?? [];
    this.written.set(this.layoutFile.path, [...recent.slice(1 - RECENT_WRITES), hash(text)]);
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

/** Quante impronte di scritture recenti si ricordano per file. */
const RECENT_WRITES = 8;

/** Attesa prima di scrivere il layout: le modifiche ravvicinate finiscono in una sola scrittura (ADR-001 D3). */
const WRITE_DELAY = 200;

/** Un file elencato, letto se è un documento markdown. */
const readListed = (f: ListedFile): Promise<ProjectFile> =>
  f.path.toLowerCase().endsWith('.md') ? readText(f) : Promise.resolve({ path: f.path });

/** Lo stesso contenuto letto: stesso testo e stessi problemi di lettura. */
const sameFile = (a: ProjectFile, b: ProjectFile) =>
  a.text === b.text && a.unreadable === b.unreadable && !!a.invalidEncoding === !!b.invalidEncoding;

const isLayout = (path: string) => /(^|\/)visualspec\.layout$/i.test(path);

const hash = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * Il layout del progetto. Il file si riconosce senza badare alle maiuscole, come nel nucleo: su un disco che non le
 * distingue, un file `VisualSpec.layout` non trovato verrebbe sostituito dal primo salvataggio.
 */
async function readLayout(
  listed: ListedFile[],
  specRoot: string,
): Promise<{ file: LayoutFile; unreadable?: string }> {
  const expected = layoutPathOf(specRoot).toLowerCase();
  const found = listed.find((f) => f.path.toLowerCase() === expected);
  if (!found) return { file: emptyLayout(layoutPathOf(specRoot)) };
  return layoutOf(found.path, await readText(found));
}

/** Il layout letto da un file; se il file non si legge resta vuoto, con l'avviso, e in sola lettura. */
function layoutOf(path: string, read: ProjectFile): { file: LayoutFile; unreadable?: string } {
  if (read.unreadable !== undefined) {
    const file = emptyLayout(path);
    file.warnings.push({ kind: 'file-non-leggibile', params: { reason: read.unreadable }, path });
    return { file, unreadable: read.unreadable };
  }
  return { file: read.text === undefined ? emptyLayout(path) : parseLayout(read.text, path) };
}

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
