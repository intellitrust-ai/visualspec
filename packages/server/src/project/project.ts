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
  ProjectErrorKind,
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

/** What a refresh from disk changed (ADR-008 D1). */
export interface Refresh {
  /** The documents created, changed or deleted, relative to the project; empty if none really changed. */
  documents: string[];
  /** The layout changed from outside (not by an application write). */
  layout: boolean;
  /** The diagram files (`.mermaid`) changed from outside. */
  diagrams: string[];
  /** The project's format changed, or the project left or entered the "format to choose" state. */
  formats: boolean;
  /**
   * With the same format, what `/api/project` says about the format changed: where the choice comes from, the
   * candidates or the formats to offer.
   */
  formatInfo: boolean;
  /** The warnings about the application files left out of place (`ignoredOwnFiles`) changed. */
  warnings: boolean;
}

/** The settings file (ADR-012 D4): if present, the format it names and the warnings of its reading. */
interface Settings extends ProjectSettings {
  present: boolean;
  warnings: Warning[];
}

/**
 * The open project (Requirement 7): the text of the documents and the resolved project, kept in memory (ADR-006 D3).
 * Reading and resolution belong to the core; here there are only the files.
 */
export class Project {
  private constructor(
    /** Absolute path of the project folder. */
    readonly folder: string,
    /** The project's files as they were read, by relative path: markdown text, reading errors. */
    private files: Map<string, ProjectFile>,
    private resolvedProject: ResolvedProject,
    /** The saved layout (ADR-001), changed in memory at once and written to disk shortly after. */
    private layoutFile: LayoutFile,
    /**
     * Where the project is (`projectName`): the project name, and the folder of `visualspec.layout` and
     * `visualspec.settings` (ADR-001 D1).
     */
    private readonly place: ProjectPlace,
    /** The settings file and the format detection (ADR-012 D4). */
    private settings: Settings,
    private detection: Detection,
    /** The warnings about the project's place (`placeWarnings`): files left where they are not looked for, opened folder. */
    private ignored: Warning[],
    /** It is not known where the documents are (`documentsUnknown`). */
    private unknownDocuments: boolean,
    private unreadableLayout?: string,
  ) {}

  /** The warnings of `visualspec.*` files left in a folder where they are not looked for (ADR-001 D1). */
  get ignoredWarnings(): Warning[] {
    return this.ignored;
  }

  /** The project's format, for `/api/project` (Requirement 20.3). */
  get format(): ProjectFormat {
    return { ...this.detection.format, available: availableFormats() };
  }

  /** The description of the project's format in the requested language; absent while the project awaits the choice. */
  describe(language: Language): FormatDescription | undefined {
    return this.detection.adapter?.describe(language);
  }

  /** Detection is ambiguous and there is no saved choice: the project waits for the user (ADR-012 D4). */
  get choosing(): boolean {
    return this.detection.format.choose;
  }

  /** The warnings of the settings and of format detection: they concern the project, not a document. */
  get formatWarnings(): Warning[] {
    return [...this.settings.warnings, ...this.detection.warnings];
  }

  /** The resolved project; it changes when the documents change on disk (ADR-008 D1). */
  get resolved(): ResolvedProject {
    return this.resolvedProject;
  }

  /**
   * Why `visualspec.layout` exists but could not be read (e.g. `EACCES`): the layout stays read-only, because writing
   * it would replace the user's file with only this session's changes.
   */
  get layoutUnreadable(): string | undefined {
    return this.unreadableLayout;
  }

  /** Warnings that do not come from the documents: a folder that could not be watched (ADR-008 D1). */
  watchWarnings: Warning[] = [];

  /** The projects with layout writes pending or in progress, even if another one was opened in the meantime. */
  private static readonly unsaved = new Set<Project>();

  /** Writes the pending layout changes of all projects: before closing, or before opening a project. */
  static async flushAll(): Promise<void> {
    await Promise.all([...Project.unsaved].map((p) => p.flush()));
  }

  get layout(): LayoutFile {
    return this.layoutFile;
  }

  private orphanCount: number | undefined;

  /**
   * The number of orphan layout entries (Requirement 5.1; ADR-001 D4). Counting them projects every saved view, so the
   * number is computed when needed and remembered until the layout (`changeLayout`) or the documents (`refresh`)
   * change.
   */
  get layoutOrphans(): number {
    return (this.orphanCount ??= layoutOrphans(this.layoutFile, this.resolvedProject).length);
  }

  /** The project name: the name of the project folder the user opened. */
  get name(): string {
    return this.place.name;
  }

  /** The folder of `visualspec.layout` and `visualspec.settings` (ADR-001 D1): the project folder. */
  get home(): string {
    return this.place.home;
  }

  /** The folder the documents are read from, relative to the project folder (e.g. `docs/specs`); empty if they coincide. */
  get subfolder(): string {
    return this.place.subfolder;
  }

  /** Opens the project in a folder: lists the files, reads the documents, resolves. */
  static async open(folder: string): Promise<Project> {
    let path = resolve(folder);
    const info = await stat(path).catch(() => undefined);
    if (!info?.isDirectory()) throw new ProjectError('not-a-folder', `Not a folder: ${path}`);
    let place = await projectName(path);
    const settings = await readSettings(place);
    // Once the project folder is open, if the settings say where the documents are that folder is opened (ADR-012 D4).
    if (settings.folder !== undefined && settings.folder !== '.' && place.folder === place.home) {
      const documents = await documentsFolder(place, settings.folder);
      // The project stays the opened one: layout and settings are there.
      if (documents) place = within(place, (path = documents));
      else
        settings.warnings.push({
          kind: 'missing-documents-folder',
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
   * Saves the documents folder chosen by the user (`.` is the project folder) in `visualspec.settings` (ADR-012 D4),
   * keeping the format. The caller then reopens the project from its folder (`home`).
   */
  chooseDocuments(folder: string): Promise<void> {
    const next = this.refreshing
      .catch(() => {})
      .then(async () => {
        const valid =
          folder === '.' || parseSettings(JSON.stringify({ folder }), '').folder === folder;
        if (!valid || (folder !== '.' && !(await documentsFolder(this.place, folder))))
          throw new ProjectError('invalid-folder', `Invalid folder: ${folder}`);
        const { format } = this.settings;
        await this.writeSettings({ ...(format !== undefined ? { format } : {}), folder });
      });
    this.refreshing = next;
    return next;
  }

  /**
   * The project does not say where the documents are and none is recognised in its folder: the user is asked
   * (Requirement 8.1; ADR-012 D4).
   */
  get choosingDocuments(): boolean {
    return this.unknownDocuments;
  }

  /** Writes the whole `visualspec.settings`, remembering the content hash (ADR-008 D2). */
  private async writeSettings(settings: ProjectSettings): Promise<void> {
    const found = await findOwnFile(this.place, SETTINGS_FILE);
    const path = found?.path ?? ownPath(this.place.prefix, SETTINGS_FILE);
    const text = serializeSettings(settings);
    this.remember(path, text);
    await atomicWrite(found?.disk ?? join(this.place.home, SETTINGS_FILE), text);
    this.settings = { present: true, ...settings, warnings: [] };
  }

  /**
   * Saves the format chosen by the user in `visualspec.settings` (Requirement 20.3; ADR-012 D4) and rereads the
   * project with that format. It goes through the refresh queue.
   */
  chooseFormat(format: FormatId): Promise<void> {
    const next = this.refreshing.catch(() => {}).then(() => this.applyChoice(format));
    this.refreshing = next;
    return next;
  }

  private async applyChoice(format: FormatId): Promise<void> {
    if (typeof format !== 'string' || !adapterById(format))
      throw new ProjectError('invalid-format', `Invalid format: ${String(format)}`);
    const specRoot = this.resolvedProject.content.specRoot;
    // The remembered documents folder stays.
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

  /** Text of a markdown document of the project, as it was read. */
  text(path: string): string | undefined {
    return this.files.get(path)?.text;
  }

  private refreshing: Promise<unknown> = Promise.resolve();

  /**
   * Updates the project after changes on disk (ADR-008 D1): lists the files again, rereads only the given ones and the
   * new ones, and resolves again if a document really changed. The layout is reread if it changed from outside: an
   * application write is recognised by the content hash (D2). One refresh at a time.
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

    // Detection is repeated when the documents or the settings change (ADR-012 D4). Settings changed from outside
    // count as at opening, and so does every change while the project awaits the choice of the format: the question
    // stays as long as detection is ambiguous. Otherwise the format in use stays, with a warning for the new
    // candidates.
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
      // A change to the settings alone that does not change the format does not reread the documents.
      if (documents.size || !sameFormats(detection, this.detection))
        resolved = resolveProject(found.content);
    }
    const formats = !sameFormats(detection, this.detection);
    const formatInfo = !formats && !sameFormatInfo(detection, this.detection);
    const layout = await this.readChangedLayout(changed);

    // From here on no waiting: requests see the old project or the new one, never one half done.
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
    // A documents folder that appeared, or disappeared, changes the question: for the tabs it is like reopening the project.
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
   * The settings reread, if `visualspec.settings` changed from outside: appeared, disappeared or changed, and not with
   * a content written by the application (ADR-008 D2).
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

  /** The existing diagram files among the changed ones, whose content was not written by the application (D2). */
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

  // ---------- Diagrams (ADR-004 D3)

  /** The diagram as it is now on disk: a `.mermaid` file, or the block `block` of a document. */
  async readDiagram(path: string, block?: number): Promise<DiagramSource | DiagramConflict> {
    const text = normalizeBom(await this.readDiagramFile(path, block));
    if (block === undefined) return { path, text };
    const found = findDiagramBlocks(text)[block];
    return found ? { path, block, text: found.code } : 'diagram-missing';
  }

  /**
   * Writes a diagram if it still has its base text (ADR-004 D3): rereads the file, and for a block replaces only its
   * content, leaving the rest identical byte for byte. The state in memory is updated at once, and the content hash
   * lets the write be recognised when the watcher reports it (ADR-008 D2). Writes go through the same queue as the
   * refreshes from disk.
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
      if (normalizeText(normalizeBom(current)) !== normalizeText(base)) return 'diagram-changed';
      // The file is written as is (D3), with the BOM if it had one.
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
    // The changed document counts at once for the following requests (ADR-008 D2).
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
   * The text of a diagram on disk, with any BOM: a `.mermaid` file of the project, or a markdown document of the
   * project if a block is asked for. Every other path is rejected (ADR-004 D3; ADR-002 D3).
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
      // Rewriting a file with invalid sequences would lose them: it is not written (ADR-006 D4).
      throw Object.assign(new Error(`Invalid encoding: ${path}`), { code: 'EILSEQ' });
    }
  }

  /**
   * Creates a diagram file (Requirement 15): inside the format folder, which is the one the file list shows
   * (ADR-012 D4), with the `.mermaid` extension, in a non-hidden folder; missing folders are created. The file must not
   * exist.
   */
  async createDiagram(path: string): Promise<DiagramSource> {
    const { specRoot, format } = this.resolvedProject.content;
    const listed = format?.root ?? specRoot;
    const parts = path.split('/');
    const valid =
      isDiagramFile(path) &&
      (listed === '' || path.startsWith(`${listed}/`)) &&
      parts.every((p) => p !== '' && !p.startsWith('.') && p !== 'node_modules');
    if (!valid) throw new ProjectError('invalid-path', `Invalid path for a diagram: ${path}`);
    const root = await realpath(this.folder);
    // Folders are checked and created one at a time: even through a link they must stay inside the project
    // (ADR-002 D3), and nothing is created outside.
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      dir = join(dir, part);
      if (!(await lstat(dir).catch(() => undefined)))
        await mkdir(dir).catch((e: NodeJS.ErrnoException) => {
          if (e.code !== 'EEXIST') throw e;
        });
      if (!inside(root, await realpath(dir)))
        throw new ProjectError('outside-project', `Path outside the project: ${path}`);
    }
    const target = join(dir, parts[parts.length - 1]!);
    const text = NEW_DIAGRAM;
    this.remember(path, text);
    await writeFile(target, text, { encoding: 'utf8', flag: 'wx' });
    await this.refresh([path]);
    return { path, text };
  }

  /** Remembers the hash of a content written by the application (ADR-008 D2). */
  private remember(path: string, text: string): void {
    const recent = this.written.get(path) ?? [];
    this.written.set(path, [...recent.slice(1 - RECENT_WRITES), hash(text)]);
  }

  /** The content read is one of those recently written by the application. */
  private isOwnWrite(path: string, text: string): boolean {
    return !!this.written.get(path)?.includes(hash(text));
  }

  /**
   * The layout reread, if it changed from outside: the file is among the changed ones (or appeared, disappeared or
   * changed name) and its content is not the one written by the application (ADR-008 D2).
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
      // Deleted from outside: without a file the layout is empty, as at opening.
      if (!this.layoutFile.views.size && this.unreadableLayout === undefined) return undefined;
      return { file: emptyLayout(ownPath(prefix, LAYOUT_FILE)) };
    }
    const text = await readText(found);
    if (text.text !== undefined && !text.invalidEncoding && this.isOwnWrite(found.path, text.text))
      return undefined;
    return layoutOf(found.path, text);
  }

  /**
   * Hashes of the latest contents written by the application, per file (ADR-008 D2). The last one is not enough: with
   * two close writes the event of the first can arrive after the second, and the file read then can be either; both
   * are ours, and the layout in memory is already the most recent.
   */
  private readonly written = new Map<string, string[]>();

  private pending: Promise<void> | undefined;
  private writing: Promise<void> = Promise.resolve();
  /**
   * The layout changes not yet written to disk. If the file changes from outside in the meantime, the reread layout
   * receives them again (`replayUnwritten`): otherwise the pending write would write the external file without them.
   * Repeating them is safe: they set positions or remove entries, and the result does not depend on how many times
   * they are applied.
   */
  private unwritten: ((layout: LayoutFile) => unknown)[] = [];

  /**
   * Changes the layout and saves it (ADR-001 D3). The change counts at once for the following requests; the write
   * happens shortly after, a single one for close changes, and the promise resolves when the file is written.
   */
  changeLayout<T>(change: (layout: LayoutFile) => T): { result: T; saved: Promise<void> } {
    if (this.layoutUnreadable !== undefined) throw new LayoutUnreadableError(this.layoutUnreadable);
    Project.unsaved.add(this);
    // The change is only in memory: the text is computed once, at the write, not at every request.
    const result = change(this.layoutFile);
    this.unwritten.push(change);
    this.orphanCount = undefined;
    return { result, saved: (this.pending ??= this.scheduleWrite()) };
  }

  /** Applies the changes not yet written to the layout reread from outside, and writes them. */
  private replayUnwritten(): void {
    if (!this.unwritten.length) return;
    // A layout that cannot be read stays read-only: the changes cannot be written.
    if (this.unreadableLayout !== undefined) {
      this.unwritten = [];
      return;
    }
    for (const change of this.unwritten) change(this.layoutFile);
    Project.unsaved.add(this);
    this.pending ??= this.scheduleWrite();
  }

  /** Writes the pending changes at once, for example before closing the program. */
  async flush(): Promise<void> {
    await this.pending?.catch(() => {});
    await this.writing.catch(() => {});
  }

  private scheduleWrite(): Promise<void> {
    return new Promise<void>((ok) => setTimeout(ok, WRITE_DELAY)).then(() => {
      this.pending = undefined;
      // One write at a time, in the order of the changes.
      const file = this.layoutFile;
      const text = serializeLayout(file);
      const sent = this.unwritten;
      const write = this.writing
        .catch(() => {})
        .then(() => this.write(text))
        .then(() => {
          // The file is reordered: the warnings of the kept lines are reread from the written text, so they point to
          // the right lines; those of the repeated entries disappear, because they are no longer in the text.
          file.warnings = parseLayout(text, file.path).warnings;
          // The written changes need not be repeated any more; those that arrived after the text stay.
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

  /** Writes the file atomically: a temporary file beside it, then the replacement. */
  private async write(text: string): Promise<void> {
    const target = await this.layoutDiskPath();
    // Before the write: the watcher can report the file just replaced, even before the promise ends.
    this.remember(this.layoutFile.path, text);
    await atomicWrite(target, text);
  }

  /**
   * The file on disk, in the project folder (ADR-001 D1): the one that already exists (also through an internal
   * link), or a new one.
   */
  private async layoutDiskPath(): Promise<string> {
    const found = await findOwnFile(this.place, LAYOUT_FILE);
    return found?.disk ?? join(this.place.home, LAYOUT_FILE);
  }
}

/** How many hashes of recent writes are remembered per file. */
const RECENT_WRITES = 8;

/** Wait before writing the layout: close changes end up in a single write (ADR-001 D3). */
const WRITE_DELAY = 200;

/** A listed file, read if it is a markdown document. */
const readListed = (f: ListedFile): Promise<ProjectFile> =>
  f.path.toLowerCase().endsWith('.md') ? readText(f) : Promise.resolve({ path: f.path });

/** The same content read: same text and same reading problems. */
const sameFile = (a: ProjectFile, b: ProjectFile) =>
  a.text === b.text && a.unreadable === b.unreadable && !!a.invalidEncoding === !!b.invalidEncoding;

const isDiagramFile = (path: string) => /\.mermaid$/i.test(path);

/** The text without the leading BOM, as `readText` reads it. */
const normalizeBom = (text: string) => text.replace(/^\uFEFF/, '');

/** The content of a new diagram file: an empty flowchart, which archyne opens. */
const NEW_DIAGRAM = 'flowchart TD\n';

const CONFLICTS: Record<'missing' | 'changed' | 'invalid', DiagramConflict> = {
  missing: 'diagram-missing',
  changed: 'diagram-changed',
  invalid: 'diagram-invalid',
};

/**
 * Writes a file atomically: a temporary file beside it, then the replacement. The replaced file keeps the permissions
 * and, if possible, the owner of the original; a file with several links (hard links) is instead written in place,
 * because the replacement would detach it from the other names.
 */
async function atomicWrite(target: string, text: string): Promise<void> {
  // A symbolic link is not followed: it is replaced with the file. The application files go through here also when a
  // link with their name was discarded because it points outside (`findOwnFile`).
  const link = await lstat(target).catch(() => undefined);
  const before = link?.isSymbolicLink() ? undefined : link;
  if (before && before.nlink > 1) return writeFile(target, text, 'utf8');
  const temp = join(dirname(target), `.${basename(target)}.${process.pid}.tmp`);
  try {
    await writeFile(temp, text, 'utf8');
    if (before) {
      await chmod(temp, before.mode & 0o7777);
      // Changing the owner succeeds only with the right privileges; otherwise the writer stays the owner.
      await chown(temp, before.uid, before.gid).catch(() => {});
    }
    await rename(temp, target);
  } catch (e) {
    await unlink(temp).catch(() => {});
    throw e;
  }
}

/**
 * The project's format (ADR-012 D4), from the read documents and the settings. `before` is the previous detection,
 * during a refresh: the format in use stays.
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

/** The same project format, and the same choice state. */
const sameFormats = (a: Detection, b: Detection) =>
  a.format.choose === b.format.choose && a.adapter === b.adapter;

/** The same information about the format, beyond the one in use: origin, candidates and formats to offer. */
const sameFormatInfo = (a: Detection, b: Detection) =>
  JSON.stringify(a.format) === JSON.stringify(b.format);

/** The project settings, in the project folder (ADR-012 D4; ADR-001 D1). */
async function readSettings(place: ProjectPlace): Promise<Settings> {
  const found = await findOwnFile(place, SETTINGS_FILE);
  if (!found) return { present: false, warnings: [] };
  const read = await readText(found);
  if (read.unreadable !== undefined) {
    return {
      present: true,
      warnings: [
        { kind: 'unreadable-file', params: { reason: read.unreadable }, path: found.path },
      ],
    };
  }
  return { present: true, ...parseSettings(read.text ?? '', found.path) };
}

/**
 * The warnings about the project's place: the application files left where they are not looked for
 * (`ignoredOwnFiles`) and, if the opened folder is a format's documents folder (`spec/`, `openspec/`), the hint to
 * open the project folder, where layout and settings are (ADR-001 D1).
 */
async function placeWarnings(place: ProjectPlace): Promise<Warning[]> {
  const opened: Warning[] =
    place.folder === place.home && rootFolders().includes(basename(place.folder))
      ? [
          {
            kind: 'documents-folder-opened',
            params: { folder: basename(place.folder) },
            path: '',
          },
        ]
      : [];
  return [...opened, ...(await ignoredOwnFiles(place))];
}

/**
 * It is not known where the documents are (ADR-012 D4): the settings do not say, the project folder has none of the
 * folders the adapters know (`spec/`, `openspec/`) and no format recognises its files.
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

/** The same project, opened from one of its folders (`folder`, real path). */
const within = (place: ProjectPlace, folder: string): ProjectPlace => ({
  ...place,
  subfolder: relative(place.home, folder).split(sep).join('/'),
  prefix: relative(folder, place.home).split(sep).join('/'),
  folder,
});

/** The documents folder of the settings, if it exists and is inside the project folder (ADR-002 D3). */
async function documentsFolder(place: ProjectPlace, folder: string): Promise<string | undefined> {
  const real = await realpath(join(place.home, ...folder.split('/'))).catch(() => undefined);
  if (!real || real === place.home || !inside(place.home, real)) return undefined;
  return (await stat(real).catch(() => undefined))?.isDirectory() ? real : undefined;
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * The application files left in the opened folder or in those the adapters know (`spec/`, `openspec/`), which are not
 * the project folder: they are not read, and a warning says where they are looked for (ADR-001 D1). Folders outside
 * the opened folder, reached through a link, are not looked at; a file that is the target of a link in use in the
 * project folder was not left behind.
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
        kind: 'ignored-file',
        params: { expected: ownPath(place.prefix, name.toLowerCase()) },
        path: root ? `${root}/${name}` : name,
      });
    }
  }
  return out;
}

/** The project layout, in the project folder (ADR-001 D1). */
async function readLayout(place: ProjectPlace): Promise<{ file: LayoutFile; unreadable?: string }> {
  const found = await findOwnFile(place, LAYOUT_FILE);
  if (!found) return { file: emptyLayout(ownPath(place.prefix, LAYOUT_FILE)) };
  return layoutOf(found.path, await readText(found));
}

/** The layout read from a file; if the file cannot be read it stays empty, with the warning, and read-only. */
function layoutOf(path: string, read: ProjectFile): { file: LayoutFile; unreadable?: string } {
  if (read.unreadable !== undefined) {
    const file = emptyLayout(path);
    file.warnings.push({ kind: 'unreadable-file', params: { reason: read.unreadable }, path });
    return { file, unreadable: read.unreadable };
  }
  return { file: read.text === undefined ? emptyLayout(path) : parseLayout(read.text, path) };
}

const LAYOUT_FILE = 'visualspec.layout';

/** Concurrent reads at opening: enough not to wait for the disk, few enough not to run out of descriptors. */
const READ_CONCURRENCY = 32;

/** `fn` on every item, with at most `limit` calls in progress; the results in the order of the items. */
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

/** An error to show the user, not an internal error: the client says its `kind` in its language (Requirement 18). */
export class ProjectError extends Error {
  constructor(
    readonly kind: ProjectErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** The path is not a diagram of the project: neither a `.mermaid` file nor a markdown document. */
export class DiagramNotFound extends Error {
  constructor(readonly path: string) {
    super(`Diagram not found: ${path}`);
  }
}

/** The layout cannot be changed: the file exists but could not be read; `code` is the reason (e.g. `EACCES`). */
export class LayoutUnreadableError extends Error {
  constructor(readonly code: string) {
    super(`visualspec.layout not readable: ${code}`);
  }
}

/**
 * The project name, the documents folder relative to it and the folder of the application files (`OwnFolder`):
 * `home` is the project folder.
 */
export interface ProjectPlace extends OwnFolder {
  name: string;
  subfolder: string;
}

/**
 * The project of a folder (ADR-001 D1): the opened folder is the project folder, and its name is the one it was
 * opened with. Layout and settings are there.
 */
export async function projectName(folder: string): Promise<ProjectPlace> {
  const real = await realpath(folder).catch(() => folder);
  return { name: basename(folder) || folder, subfolder: '', home: real, prefix: '', folder: real };
}
