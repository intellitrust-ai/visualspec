import { createHash } from 'node:crypto';
import {
  chmod,
  chown,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import {
  adapterById,
  availableFormats,
  detectAndRead,
  emptyLayout,
  findDiagramBlocks,
  normalizeText,
  parseSettings,
  replaceDiagramBlock,
  layoutOrphans,
  parseLayout,
  readProject,
  resolveProject,
  serializeLayout,
  serializeSettings,
  rootFolders,
  SETTINGS_FILE,
  type Detection,
  type LayoutFile,
  type ProjectFile,
  type ProjectSettings,
  type ResolvedProject,
} from '@visualspec/core';
import type {
  DiagramConflict,
  DiagramSource,
  DiagramWrite,
  FormatDescription,
  FormatId,
  Language,
  ProjectFormat,
  Warning,
} from '@visualspec/protocol';
import {
  findOwnFile,
  OWN_FILE,
  inside,
  listProject,
  ownPath,
  readText,
  safePath,
  type ListedFile,
  type OwnFolder,
} from './fs';

/** Cosa ha cambiato un aggiornamento dal disco (ADR-008 D1). */
export interface Refresh {
  /** I documenti creati, modificati o eliminati, relativi al progetto; vuoto se nessuno è cambiato davvero. */
  documents: string[];
  /** Il layout è cambiato da fuori (non per una scrittura dell'applicazione). */
  layout: boolean;
  /** I file di diagramma (`.mermaid`) cambiati da fuori. */
  diagrams: string[];
  /** È cambiato il formato del progetto, o il progetto è passato dallo stato "formato da scegliere" o vi è entrato. */
  formats: boolean;
  /**
   * Con lo stesso formato, è cambiato ciò che `/api/project` dice del formato: l'origine della scelta, le candidate o
   * i formati da proporre.
   */
  formatInfo: boolean;
  /** Sono cambiati gli avvisi dei file dell'applicazione rimasti fuori posto (`ignoredOwnFiles`). */
  warnings: boolean;
}

/** Il file delle impostazioni (ADR-012 D4): se c'è, il formato che indica e gli avvisi della sua lettura. */
interface Settings extends ProjectSettings {
  present: boolean;
  warnings: Warning[];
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
    /**
     * Dove sta la cartella aperta nel suo repository (`projectName`): il nome del progetto, e la cartella di
     * `visualspec.layout` e `visualspec.settings` (ADR-001 D1).
     */
    private readonly place: ProjectPlace,
    /** Il file delle impostazioni e il riconoscimento del formato (ADR-012 D4). */
    private settings: Settings,
    private detection: Detection,
    /** Gli avvisi sul luogo del progetto (`placeWarnings`): file rimasti dove non si cercano, cartella aperta. */
    private ignored: Warning[],
    /** Non si sa dove sono i documenti (`documentsUnknown`). */
    private unknownDocuments: boolean,
    private unreadableLayout?: string,
  ) {}

  /** Gli avvisi dei file `visualspec.*` rimasti in una cartella in cui non si cercano (ADR-001 D1). */
  get ignoredWarnings(): Warning[] {
    return this.ignored;
  }

  /** Il formato del progetto, per `/api/project` (Requisito 20.3). */
  get format(): ProjectFormat {
    return { ...this.detection.format, available: availableFormats() };
  }

  /** La descrizione del formato del progetto nella lingua chiesta; assente mentre il progetto aspetta la scelta. */
  describe(language: Language): FormatDescription | undefined {
    return this.detection.adapter?.describe(language);
  }

  /** Il riconoscimento è ambiguo e non c'è una scelta salvata: il progetto aspetta l'utente (ADR-012 D4). */
  get choosing(): boolean {
    return this.detection.format.choose;
  }

  /** Gli avvisi delle impostazioni e del riconoscimento del formato: riguardano il progetto, non un documento. */
  get formatWarnings(): Warning[] {
    return [...this.settings.warnings, ...this.detection.warnings];
  }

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

  /** Il nome del progetto: la cartella del repository che contiene la cartella aperta, o la cartella aperta. */
  get name(): string {
    return this.place.name;
  }

  /** La cartella di `visualspec.layout` e `visualspec.settings` (ADR-001 D1): quella del repository, o quella aperta. */
  get home(): string {
    return this.place.home;
  }

  /** La cartella aperta relativa al repository (es. `spec`); vuota se coincidono o se non c'è un repository. */
  get subfolder(): string {
    return this.place.subfolder;
  }

  /** Apre il progetto in una cartella: elenca i file, legge i documenti, risolve. */
  static async open(folder: string): Promise<Project> {
    let path = resolve(folder);
    const info = await stat(path).catch(() => undefined);
    if (!info?.isDirectory()) throw new ProjectError(`Non è una cartella: ${path}`);
    let place = await projectName(path);
    const settings = await readSettings(place);
    // Aperta la cartella del progetto, se le impostazioni dicono dove sono i documenti si apre quella (ADR-012 D4).
    if (settings.folder !== undefined && settings.folder !== '.' && place.folder === place.home) {
      const documents = await documentsFolder(place, settings.folder);
      // Il progetto resta quello aperto: lì stanno layout e impostazioni.
      if (documents) place = within(place, (path = documents));
      else
        settings.warnings.push({
          kind: 'cartella-documenti-mancante',
          params: { folder: settings.folder },
          path: ownPath(place.prefix, SETTINGS_FILE),
        });
    }
    const { specRoot, files: listed } = await listProject(path);
    const read = await mapLimited(listed, READ_CONCURRENCY, readListed);
    const files = new Map(read.map((f) => [f.path, f]));
    const { detection, content } = detect(read, settings, specRoot, place);
    const resolved = resolveProject(content);
    const layout = await readLayout(place);
    return new Project(
      path,
      files,
      resolved,
      layout.file,
      place,
      settings,
      detection,
      await placeWarnings(place),
      await documentsUnknown(place, settings, detection),
      layout.unreadable,
    );
  }

  /**
   * Salva la cartella dei documenti scelta dall'utente (`.` è la cartella del progetto) in `visualspec.settings`
   * (ADR-012 D4), tenendo il formato. Il chiamante riapre poi il progetto dalla sua cartella (`home`).
   */
  chooseDocuments(folder: string): Promise<void> {
    const next = this.refreshing
      .catch(() => {})
      .then(async () => {
        const valid =
          folder === '.' || parseSettings(JSON.stringify({ folder }), '').folder === folder;
        if (!valid || (folder !== '.' && !(await documentsFolder(this.place, folder))))
          throw new ProjectError(`Cartella non valida: ${folder}`);
        const { format } = this.settings;
        await this.writeSettings({ ...(format !== undefined ? { format } : {}), folder });
      });
    this.refreshing = next;
    return next;
  }

  /**
   * Il progetto non dice dove sono i documenti e nella sua cartella non se ne riconosce nessuno: si chiede all'utente
   * (Requisito 8.1; ADR-012 D4).
   */
  get choosingDocuments(): boolean {
    return this.unknownDocuments;
  }

  /** Scrive `visualspec.settings` per intero, ricordando l'impronta del contenuto (ADR-008 D2). */
  private async writeSettings(settings: ProjectSettings): Promise<void> {
    const found = await findOwnFile(this.place, SETTINGS_FILE);
    const path = found?.path ?? ownPath(this.place.prefix, SETTINGS_FILE);
    const text = serializeSettings(settings);
    this.remember(path, text);
    await atomicWrite(found?.disk ?? join(this.place.home, SETTINGS_FILE), text);
    this.settings = { present: true, ...settings, warnings: [] };
  }

  /**
   * Salva il formato scelto dall'utente in `visualspec.settings` (Requisito 20.3; ADR-012 D4) e rilegge il progetto
   * con quel formato. Passa dalla coda degli aggiornamenti.
   */
  chooseFormat(format: FormatId): Promise<void> {
    const next = this.refreshing.catch(() => {}).then(() => this.applyChoice(format));
    this.refreshing = next;
    return next;
  }

  private async applyChoice(format: FormatId): Promise<void> {
    if (typeof format !== 'string' || !adapterById(format))
      throw new ProjectError(`Formato non valido: ${String(format)}`);
    const specRoot = this.resolvedProject.content.specRoot;
    // La cartella dei documenti ricordata resta.
    const { folder } = this.settings;
    await this.writeSettings({ format, ...(folder !== undefined ? { folder } : {}) });
    const { detection, content } = detect(
      [...this.files.values()],
      this.settings,
      specRoot,
      this.place,
    );
    this.detection = detection;
    this.resolvedProject = resolveProject(content);
    this.orphanCount = undefined;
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
    const { specRoot, files: listed } = await listProject(this.folder);
    const read = await mapLimited(listed, READ_CONCURRENCY, (f) => {
      const known = this.files.get(f.path);
      return known && !changed.has(f.path) ? Promise.resolve(known) : readListed(f);
    });
    const documents = new Set<string>();
    const next = new Map(read.map((f) => [f.path, f]));
    for (const f of read) {
      const before = this.files.get(f.path);
      if (!before || !sameFile(before, f)) documents.add(f.path);
    }
    for (const path of this.files.keys()) if (!next.has(path)) documents.add(path);

    // Il riconoscimento si ripete quando cambiano i documenti o le impostazioni (ADR-012 D4). Le impostazioni cambiate
    // da fuori valgono come all'apertura, e così ogni cambiamento mentre il progetto aspetta la scelta del formato:
    // la domanda resta finché il riconoscimento è ambiguo. Altrimenti il formato in uso resta, con un avviso per le
    // candidate nuove.
    const settings = await this.readChangedSettings(changed);
    let detection = this.detection;
    let resolved = this.resolvedProject;
    if (documents.size || settings) {
      const keep = !settings && !this.detection.format.choose;
      const found = detect(
        read,
        settings ?? this.settings,
        specRoot,
        this.place,
        keep ? this.detection : undefined,
      );
      detection = found.detection;
      // Una modifica delle sole impostazioni che non cambia il formato non rilegge i documenti.
      if (documents.size || !sameFormats(detection, this.detection))
        resolved = resolveProject(found.content);
    }
    const formats = !sameFormats(detection, this.detection);
    const formatInfo = !formats && !sameFormatInfo(detection, this.detection);
    const layout = await this.readChangedLayout(changed);

    // Da qui in poi nessuna attesa: le richieste vedono il progetto vecchio o quello nuovo, mai uno a metà.
    this.files = next;
    if (settings) this.settings = settings;
    this.detection = detection;
    this.resolvedProject = resolved;
    if (layout) {
      this.layoutFile = layout.file;
      this.unreadableLayout = layout.unreadable;
      this.replayUnwritten();
    }
    if (documents.size || layout) this.orphanCount = undefined;
    const diagrams = await this.changedDiagrams(listed, changed, documents);
    const ignored = await placeWarnings(this.place);
    const warnings = JSON.stringify(ignored) !== JSON.stringify(this.ignored);
    this.ignored = ignored;
    // Una cartella dei documenti comparsa, o sparita, cambia la domanda: per le schede è come riaprire il progetto.
    const unknown = await documentsUnknown(this.place, this.settings, detection);
    const asking = unknown !== this.unknownDocuments;
    this.unknownDocuments = unknown;
    return {
      documents: [...documents].sort(),
      layout: !!layout,
      diagrams,
      formats: formats || asking,
      formatInfo,
      warnings,
    };
  }

  /**
   * Le impostazioni rilette, se `visualspec.settings` è cambiato da fuori: comparso, sparito o modificato, e non con
   * un contenuto scritto dall'applicazione (ADR-008 D2).
   */
  private async readChangedSettings(changed: Set<string>): Promise<Settings | undefined> {
    const { prefix } = this.place;
    const expected = ownPath(prefix, SETTINGS_FILE).toLowerCase();
    const touched = [...changed].some((p) => p.toLowerCase() === expected);
    const found = await findOwnFile(this.place, SETTINGS_FILE);
    if (!touched && !!found === this.settings.present) return undefined;
    if (found) {
      const read = await readText(found);
      if (read.text !== undefined && this.isOwnWrite(found.path, read.text)) return undefined;
    }
    return readSettings(this.place);
  }

  /** I file di diagramma esistenti tra quelli cambiati, il cui contenuto non è stato scritto dall'applicazione (D2). */
  private async changedDiagrams(
    listed: ListedFile[],
    changed: Set<string>,
    documents: Set<string>,
  ): Promise<string[]> {
    const out: string[] = [];
    for (const f of listed) {
      if (!changed.has(f.path) || documents.has(f.path) || !isDiagramFile(f.path)) continue;
      const read = await readText(f);
      if (read.text !== undefined && this.isOwnWrite(f.path, read.text)) continue;
      out.push(f.path);
    }
    return out;
  }

  // ---------- Diagrammi (ADR-004 D3)

  /** Il diagramma come è ora sul disco: un file `.mermaid`, o il blocco `block` di un documento. */
  async readDiagram(path: string, block?: number): Promise<DiagramSource | DiagramConflict> {
    const text = normalizeBom(await this.readDiagramFile(path, block));
    if (block === undefined) return { path, text };
    const found = findDiagramBlocks(text)[block];
    return found ? { path, block, text: found.code } : 'diagramma-mancante';
  }

  /**
   * Scrive un diagramma se ha ancora il testo di partenza (ADR-004 D3): rilegge il file, e per un blocco sostituisce
   * solo il suo contenuto, lasciando il resto identico byte per byte. Lo stato in memoria si aggiorna subito, e
   * l'impronta del contenuto fa riconoscere la scrittura quando l'osservatore la segnala (ADR-008 D2). Le scritture
   * passano dalla stessa coda degli aggiornamenti dal disco.
   */
  writeDiagram(change: DiagramWrite): Promise<DiagramSource | DiagramConflict> {
    const next = this.refreshing.catch(() => {}).then(() => this.applyDiagramWrite(change));
    this.refreshing = next;
    return next;
  }

  private async applyDiagramWrite(change: DiagramWrite): Promise<DiagramSource | DiagramConflict> {
    const { path, block, base, text } = change;
    const current = await this.readDiagramFile(path, block);
    let written: string;
    if (block === undefined) {
      if (normalizeText(normalizeBom(current)) !== normalizeText(base)) return 'diagramma-cambiato';
      // Il file si scrive così com'è (D3), con il BOM se l'aveva.
      written = (current.startsWith('\uFEFF') ? '\uFEFF' : '') + text;
    } else {
      const replaced = replaceDiagramBlock(current, block, base, text);
      if ('conflict' in replaced) return CONFLICTS[replaced.conflict];
      written = replaced.text;
    }
    const target = await safePath(this.folder, path);
    this.remember(path, normalizeBom(written));
    await atomicWrite(target, written);
    if (block === undefined) return { path, text };
    // Il documento cambiato vale subito per le richieste successive (ADR-008 D2).
    const files = new Map(this.files);
    files.set(path, { path, text: normalizeBom(written) });
    this.files = files;
    const specRoot = this.resolvedProject.content.specRoot;
    const adapter = this.detection.adapter;
    this.resolvedProject = resolveProject(
      adapter
        ? readProject([...files.values()], adapter, specRoot)
        : detect([...files.values()], this.settings, specRoot, this.place).content,
    );
    this.orphanCount = undefined;
    return { path, block, text: findDiagramBlocks(normalizeBom(written))[block]!.code };
  }

  /**
   * Il testo di un diagramma sul disco, con l'eventuale BOM: un file `.mermaid` del progetto, o un documento markdown
   * del progetto se si chiede un blocco. Ogni altro percorso è rifiutato (ADR-004 D3; ADR-002 D3).
   */
  private async readDiagramFile(path: string, block: number | undefined): Promise<string> {
    const known =
      block === undefined
        ? this.resolvedProject.content.files.some((f) => f.path === path && f.kind === 'diagram')
        : this.files.get(path)?.text !== undefined;
    if (!known) throw new DiagramNotFound(path);
    const bytes = await readFile(await safePath(this.folder, path));
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      // Riscrivere un file con sequenze non valide le perderebbe: non si scrive (ADR-006 D4).
      throw Object.assign(new Error(`Codifica non valida: ${path}`), { code: 'EILSEQ' });
    }
  }

  /**
   * Crea un file di diagramma (Requisito 15): dentro la cartella del formato, che è quella che l'elenco dei file
   * mostra (ADR-012 D4), con estensione `.mermaid`, in una cartella non nascosta; le cartelle mancanti si creano. Il
   * file non deve esistere.
   */
  async createDiagram(path: string): Promise<DiagramSource> {
    const { specRoot, format } = this.resolvedProject.content;
    const listed = format?.root ?? specRoot;
    const parts = path.split('/');
    const valid =
      isDiagramFile(path) &&
      (listed === '' || path.startsWith(`${listed}/`)) &&
      parts.every((p) => p !== '' && !p.startsWith('.') && p !== 'node_modules');
    if (!valid) throw new ProjectError(`Percorso non valido per un diagramma: ${path}`);
    const root = await realpath(this.folder);
    // Le cartelle si controllano e si creano una alla volta: anche attraverso un collegamento devono restare dentro il
    // progetto (ADR-002 D3), e fuori non si crea nulla.
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      dir = join(dir, part);
      if (!(await lstat(dir).catch(() => undefined)))
        await mkdir(dir).catch((e: NodeJS.ErrnoException) => {
          if (e.code !== 'EEXIST') throw e;
        });
      if (!inside(root, await realpath(dir)))
        throw new ProjectError(`Percorso fuori dal progetto: ${path}`);
    }
    const target = join(dir, parts[parts.length - 1]!);
    const text = NEW_DIAGRAM;
    this.remember(path, text);
    await writeFile(target, text, { encoding: 'utf8', flag: 'wx' });
    await this.refresh([path]);
    return { path, text };
  }

  /** Ricorda l'impronta di un contenuto scritto dall'applicazione (ADR-008 D2). */
  private remember(path: string, text: string): void {
    const recent = this.written.get(path) ?? [];
    this.written.set(path, [...recent.slice(1 - RECENT_WRITES), hash(text)]);
  }

  /** Il contenuto letto è uno di quelli scritti di recente dall'applicazione. */
  private isOwnWrite(path: string, text: string): boolean {
    return !!this.written.get(path)?.includes(hash(text));
  }

  /**
   * Il layout riletto, se è cambiato da fuori: il file è tra quelli cambiati (o è comparso, o sparito, o ha cambiato
   * nome) e il suo contenuto non è quello scritto dall'applicazione (ADR-008 D2).
   */
  private async readChangedLayout(
    changed: Set<string>,
  ): Promise<{ file: LayoutFile; unreadable?: string } | undefined> {
    const { prefix } = this.place;
    const found = await findOwnFile(this.place, LAYOUT_FILE);
    const current = this.layoutFile.path;
    const touched =
      [...changed].some((p) => p.toLowerCase() === current.toLowerCase()) ||
      (found?.path ?? ownPath(prefix, LAYOUT_FILE)) !== current;
    if (!touched) return undefined;
    if (!found) {
      // Eliminato da fuori: senza file il layout è vuoto, come all'apertura.
      if (!this.layoutFile.views.size && this.unreadableLayout === undefined) return undefined;
      return { file: emptyLayout(ownPath(prefix, LAYOUT_FILE)) };
    }
    const text = await readText(found);
    if (text.text !== undefined && !text.invalidEncoding && this.isOwnWrite(found.path, text.text))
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
   * Le modifiche del layout non ancora scritte sul disco. Se nel frattempo il file cambia da fuori, il layout riletto
   * le riceve di nuovo (`replayUnwritten`): altrimenti la scrittura in attesa scriverebbe il file esterno senza di esse.
   * Ripeterle è sicuro: impostano posizioni o tolgono voci, e il risultato non dipende da quante volte si applicano.
   */
  private unwritten: ((layout: LayoutFile) => unknown)[] = [];

  /**
   * Modifica il layout e lo salva (ADR-001 D3). La modifica vale subito per le richieste successive; la scrittura
   * avviene poco dopo, una sola per le modifiche ravvicinate, e la promessa si risolve quando il file è scritto.
   */
  changeLayout<T>(change: (layout: LayoutFile) => T): { result: T; saved: Promise<void> } {
    if (this.layoutUnreadable !== undefined) throw new LayoutUnreadableError(this.layoutUnreadable);
    Project.unsaved.add(this);
    // La modifica vale solo in memoria: il testo si ricava una volta, alla scrittura, non a ogni richiesta.
    const result = change(this.layoutFile);
    this.unwritten.push(change);
    this.orphanCount = undefined;
    return { result, saved: (this.pending ??= this.scheduleWrite()) };
  }

  /** Applica al layout riletto da fuori le modifiche non ancora scritte, e le scrive. */
  private replayUnwritten(): void {
    if (!this.unwritten.length) return;
    // Un layout non leggibile resta in sola lettura: le modifiche non si possono scrivere.
    if (this.unreadableLayout !== undefined) {
      this.unwritten = [];
      return;
    }
    for (const change of this.unwritten) change(this.layoutFile);
    Project.unsaved.add(this);
    this.pending ??= this.scheduleWrite();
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
      const sent = this.unwritten;
      const write = this.writing
        .catch(() => {})
        .then(() => this.write(text))
        .then(() => {
          // Il file è riordinato: gli avvisi delle righe conservate si rileggono dal testo scritto, così indicano le
          // righe giuste; quelli delle voci ripetute spariscono, perché nel testo non ci sono più.
          file.warnings = parseLayout(text, file.path).warnings;
          // Le modifiche scritte non vanno più ripetute; restano quelle arrivate dopo il testo.
          this.unwritten = this.unwritten.filter((c) => !sent.includes(c));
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
    this.remember(this.layoutFile.path, text);
    await atomicWrite(target, text);
  }

  /**
   * Il file sul disco, nella cartella del repository (ADR-001 D1): quello che esiste già (anche tramite un collegamento
   * interno), oppure uno nuovo.
   */
  private async layoutDiskPath(): Promise<string> {
    const found = await findOwnFile(this.place, LAYOUT_FILE);
    return found?.disk ?? join(this.place.home, LAYOUT_FILE);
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

const isDiagramFile = (path: string) => /\.mermaid$/i.test(path);

/** Il testo senza il BOM iniziale, come lo legge `readText`. */
const normalizeBom = (text: string) => text.replace(/^\uFEFF/, '');

/** Il contenuto di un file di diagramma nuovo: un diagramma di flusso vuoto, che archyne apre. */
const NEW_DIAGRAM = 'flowchart TD\n';

const CONFLICTS: Record<'missing' | 'changed' | 'invalid', DiagramConflict> = {
  missing: 'diagramma-mancante',
  changed: 'diagramma-cambiato',
  invalid: 'diagramma-non-valido',
};

/**
 * Scrive un file in modo atomico: un file temporaneo accanto, poi la sostituzione. Il file sostituito tiene i permessi
 * e, se si può, il proprietario dell'originale; un file con più collegamenti (hard link) si scrive invece al suo posto,
 * perché la sostituzione lo staccherebbe dagli altri nomi.
 */
async function atomicWrite(target: string, text: string): Promise<void> {
  // Un collegamento simbolico non si attraversa: si sostituisce con il file. I file dell'applicazione passano di qui
  // anche quando un collegamento con il loro nome è stato scartato perché punta fuori (`findOwnFile`).
  const link = await lstat(target).catch(() => undefined);
  const before = link?.isSymbolicLink() ? undefined : link;
  if (before && before.nlink > 1) return writeFile(target, text, 'utf8');
  const temp = join(dirname(target), `.${basename(target)}.${process.pid}.tmp`);
  try {
    await writeFile(temp, text, 'utf8');
    if (before) {
      await chmod(temp, before.mode & 0o7777);
      // Cambiare il proprietario riesce solo con i privilegi giusti; altrimenti resta chi scrive.
      await chown(temp, before.uid, before.gid).catch(() => {});
    }
    await rename(temp, target);
  } catch (e) {
    await unlink(temp).catch(() => {});
    throw e;
  }
}

/**
 * Il formato del progetto (ADR-012 D4), dai documenti letti e dalle impostazioni. `before` è il riconoscimento
 * precedente, durante un aggiornamento: il formato in uso resta.
 */
function detect(
  files: ProjectFile[],
  settings: Settings,
  specRoot: string,
  place: ProjectPlace,
  before?: Detection,
): ReturnType<typeof detectAndRead> {
  return detectAndRead(files, {
    specRoot,
    settingsFile: ownPath(place.prefix, SETTINGS_FILE),
    ...(settings.format !== undefined ? { settings: settings.format } : {}),
    ...(before ? { current: before.format } : {}),
  });
}

/** Lo stesso formato del progetto, e lo stesso stato di scelta. */
const sameFormats = (a: Detection, b: Detection) =>
  a.format.choose === b.format.choose && a.adapter === b.adapter;

/** Le stesse informazioni sul formato, oltre a quello in uso: origine, candidate e formati da proporre. */
const sameFormatInfo = (a: Detection, b: Detection) =>
  JSON.stringify(a.format) === JSON.stringify(b.format);

/** Le impostazioni del progetto, nella cartella del repository (ADR-012 D4; ADR-001 D1). */
async function readSettings(place: ProjectPlace): Promise<Settings> {
  const found = await findOwnFile(place, SETTINGS_FILE);
  if (!found) return { present: false, warnings: [] };
  const read = await readText(found);
  if (read.unreadable !== undefined) {
    return {
      present: true,
      warnings: [
        { kind: 'file-non-leggibile', params: { reason: read.unreadable }, path: found.path },
      ],
    };
  }
  return { present: true, ...parseSettings(read.text ?? '', found.path) };
}

/**
 * Gli avvisi sul luogo del progetto: i file dell'applicazione rimasti dove non si cercano (`ignoredOwnFiles`) e,
 * se la cartella aperta è quella dei documenti di un formato (`spec/`, `openspec/`), il suggerimento di aprire la
 * cartella del progetto, dove stanno layout e impostazioni (ADR-001 D1).
 */
async function placeWarnings(place: ProjectPlace): Promise<Warning[]> {
  const opened: Warning[] =
    place.folder === place.home && rootFolders().includes(basename(place.folder))
      ? [
          {
            kind: 'cartella-documenti-aperta',
            params: { folder: basename(place.folder) },
            path: '',
          },
        ]
      : [];
  return [...opened, ...(await ignoredOwnFiles(place))];
}

/**
 * Non si sa dove sono i documenti (ADR-012 D4): le impostazioni non lo dicono, la cartella del progetto non ha
 * nessuna delle cartelle che gli adattatori conoscono (`spec/`, `openspec/`) e nessun formato riconosce i suoi file.
 */
async function documentsUnknown(
  place: ProjectPlace,
  settings: Settings,
  detection: Detection,
): Promise<boolean> {
  if (settings.folder !== undefined || place.folder !== place.home) return false;
  if (detection.format.candidates.length || detection.format.choose) return false;
  for (const name of rootFolders()) {
    if ((await stat(join(place.folder, name)).catch(() => undefined))?.isDirectory()) return false;
  }
  return true;
}

/** Lo stesso progetto, aperto da una sua cartella (`folder`, percorso reale). */
const within = (place: ProjectPlace, folder: string): ProjectPlace => ({
  ...place,
  subfolder: relative(place.home, folder).split(sep).join('/'),
  prefix: relative(folder, place.home).split(sep).join('/'),
  folder,
});

/** La cartella dei documenti delle impostazioni, se esiste ed è dentro la cartella del progetto (ADR-002 D3). */
async function documentsFolder(place: ProjectPlace, folder: string): Promise<string | undefined> {
  const real = await realpath(join(place.home, ...folder.split('/'))).catch(() => undefined);
  if (!real || real === place.home || !inside(place.home, real)) return undefined;
  return (await stat(real).catch(() => undefined))?.isDirectory() ? real : undefined;
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * I file dell'applicazione rimasti nella cartella aperta o in quelle che gli adattatori conoscono (`spec/`,
 * `openspec/`), che non sono la cartella del progetto: non si leggono, e un avviso dice dove si cercano (ADR-001 D1).
 * Le cartelle fuori dalla cartella aperta, raggiunte con un collegamento, non si guardano; un file che è il
 * bersaglio di un collegamento in uso nella cartella del progetto non è rimasto indietro.
 */
async function ignoredOwnFiles(place: ProjectPlace): Promise<Warning[]> {
  const used = new Set<string>();
  for (const name of [LAYOUT_FILE, SETTINGS_FILE]) {
    const found = await findOwnFile(place, name);
    if (found) used.add(found.disk);
  }
  const seen = new Set<string>([place.home]);
  const out: Warning[] = [];
  for (const root of ['', ...rootFolders()]) {
    const dir = await realpath(join(place.folder, root)).catch(() => undefined);
    if (!dir || seen.has(dir) || !inside(place.folder, dir)) continue;
    seen.add(dir);
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => OWN_FILE.test(n));
    for (const name of names.sort()) {
      if (used.has(await realpath(join(dir, name)).catch(() => join(dir, name)))) continue;
      out.push({
        kind: 'file-ignorato',
        params: { expected: ownPath(place.prefix, name.toLowerCase()) },
        path: root ? `${root}/${name}` : name,
      });
    }
  }
  return out;
}

/** Il layout del progetto, nella cartella del progetto (ADR-001 D1). */
async function readLayout(place: ProjectPlace): Promise<{ file: LayoutFile; unreadable?: string }> {
  const found = await findOwnFile(place, LAYOUT_FILE);
  if (!found) return { file: emptyLayout(ownPath(place.prefix, LAYOUT_FILE)) };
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

const LAYOUT_FILE = 'visualspec.layout';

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

/** Il percorso non è un diagramma del progetto: né un file `.mermaid` né un documento markdown. */
export class DiagramNotFound extends Error {
  constructor(readonly path: string) {
    super(`Diagramma non trovato: ${path}`);
  }
}

/** Il layout non si può modificare: il file esiste ma non si è potuto leggere; `code` è il motivo (es. `EACCES`). */
export class LayoutUnreadableError extends Error {
  constructor(readonly code: string) {
    super(`visualspec.layout non leggibile: ${code}`);
  }
}

/**
 * Il nome del progetto, la cartella aperta relativa a esso e la cartella dei file dell'applicazione (`OwnFolder`):
 * `home` è la cartella del progetto.
 */
export interface ProjectPlace extends OwnFolder {
  name: string;
  subfolder: string;
}

/**
 * Il progetto di una cartella (ADR-001 D1): la cartella aperta è la cartella del progetto, e il suo nome è quello
 * con cui è stata aperta. Lì stanno layout e impostazioni.
 */
export async function projectName(folder: string): Promise<ProjectPlace> {
  const real = await realpath(folder).catch(() => folder);
  return { name: basename(folder) || folder, subfolder: '', home: real, prefix: '', folder: real };
}
