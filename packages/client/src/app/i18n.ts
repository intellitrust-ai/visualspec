import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type {
  ErrorResponse,
  FormatDescription,
  FormatWarning,
  Language,
  ProjectErrorKind,
  Warning,
  WarningKind,
  WarningParams,
} from '@visualspec/protocol';
import { EN } from './i18n-en';
import { IT } from './i18n-it';

/**
 * The interface languages (Requirement 18). The texts of each language are a `Messages` dictionary in
 * i18n-<language>.ts, read through a signal, so the language changes without reloading the page: Angular's i18n
 * (`$localize`) would produce one application per language instead.
 */
export type Lang = Language;

export const LANGS: readonly Lang[] = ['it', 'en'];

/**
 * The application's texts in the node and link labels, used by `notation.ts`. The names of types, statuses and
 * relations belong to the format: they come from its description (ADR-012 D3).
 */
export interface NotationText {
  lang: Lang;
  /** The descendants gathered on an element's node by a reference to a subtree (`+ 4 children`). */
  children(n: number): string;
  /** The progress of an element that has one, like a change's tasks (Requirement 3.1). */
  progress(done: number, total: number): string;
}

export interface Messages {
  langName: string;
  /** The theme switch (Requirement 19). */
  theme: { label: string; system: string; light: string; dark: string };
  /** Closes the project and goes back to the folder picker (Requirement 7). */
  changeProject: string;
  changeProjectHint: string;
  serverUnreachable: string;
  serverNotResponding: string;
  back: string;
  overviewContent: string;
  modes: { graph: string; document: string };
  /** The names of the application's own views; the others take their names from the format (ADR-012 D3). */
  views: Record<string, string>;
  /** The documents' format (Requirement 20.3): the one in use, the question at opening and the command to change it. */
  formats: {
    /** The button with the format in use, which opens the choice. */
    button: string;
    hint: string;
    title: string;
    /** Detection is ambiguous: the user is asked before the project is shown. */
    question: string;
    /** The command to change the formats. */
    change: string;
    current: string;
    choose: string;
    cancel: string;
    none: string;
    failed(reason: string): string;
  };
  loading: string;
  loadingView: string;
  viewNotFound: string;
  /** The shown document or view was deleted on disk (ADR-008 D4). */
  removedDocument(path: string): string;
  removedView(view: string): string;
  dismiss: string;
  document: {
    notFound: string;
    showInGraph: string;
    /** The placeholder of a diagram, until it is drawn in its place (PLAN-1, stage 7). */
    diagram: string;
    /** The command that opens a diagram block in the editor (ADR-004 D1). */
    editDiagram: string;
  };
  detail: {
    label: string;
    close: string;
    /** The handle that widens or narrows the panel (Requirement 10). */
    resize: string;
    resizeHint: string;
    openDocument: string;
    openView: string;
    notFound: string;
    date: string;
    /** The type of a relation that is a citation (Requirement 9.2). */
    citation: string;
    attributes: string;
    outgoing: string;
    incoming: string;
    none: string;
    /** A relation born from a `Req-N.*` reference (format-archcentric.md, section 6.3). */
    subtree(id: string): string;
    unresolved: string;
    /** The text a change proposes for the element (Requirement 22.2), followed by the change. */
    proposed: string;
    warnings: string;
  };
  search: {
    label: string;
    placeholder: string;
    none: string;
    results(n: number): string;
    /** The mark, in the file list, of the documents that contain results. */
    inFile: string;
    clear: string;
  };
  filters: {
    button: string;
    label: string;
    kinds: string;
    status: string;
    /** The "not given" value of the status and attribute filters (Requirement 11). */
    unset: string;
    relations: string;
    citations: string;
    show: string;
    external: string;
    incoming: string;
    reset: string;
  };
  warnings: {
    button(n: number): string;
    title: string;
    none: string;
    project: string;
    line(n: number): string;
    /** The text of every warning kind (Requirement 14), from its parameters. */
    kinds: { [K in WarningKind]: (p: WarningParams[K]) => string };
    /** The reasons a file cannot be read, from the system error code. */
    reasons: Record<string, string>;
  };
  files: {
    filter: string;
    empty: string;
    label: string;
    warnings(n: number): string;
    /** The command that creates a diagram file (Requirement 15). */
    newDiagram: string;
    newDiagramPath: string;
    /** The name proposed for a new diagram. */
    newDiagramName: string;
    create: string;
    cancel: string;
    createFailed(reason: string): string;
    invalidPath: string;
    /** The handle that widens or narrows the file list. */
    resize: string;
    resizeHint: string;
  };
  graph: {
    zoomOut: string;
    zoomIn: string;
    fit: string;
    layoutFailed: string;
    /**
     * The view's layout mode (Requirement 5.1; ADR-007 D2): manual, or automatic in a direction. `short` is the button
     * text, `name` the name for assistive technologies, `hint` the explanation.
     */
    layout: string;
    layoutModes: Record<
      'manual' | 'up' | 'right' | 'down',
      { short: string; name: string; hint: string }
    >;
    /** Deletes the layout entries of elements that no longer exist (Requirement 5.1). */
    removeOrphans(n: number): string;
    removeOrphansHint: string;
    /** The route of the selected link (Requirement 5). */
    route: string;
    straight: string;
    orthogonal: string;
    linkHint: string;
    saveFailed(reason: string): string;
    /** The reason of a failed save that is not a system error (`SaveFailure` in `layout-store.ts`). */
    saveReasons: { offline: string; stale: string; rejected: string; server: string };
    saving: string;
    saved: string;
  };
  /** The diagram editor (ADR-004; Requirements 13 and 15). */
  diagramEditor: {
    title: string;
    loading: string;
    saving: string;
    saved: string;
    close: string;
    conflicts: Record<
      'diagram-changed' | 'diagram-missing' | 'diagram-invalid' | 'diagram-external',
      string
    >;
    useDisk: string;
    keepMine: string;
    saveFailed(reason: string): string;
    /** The diagram could not be read from the server. */
    readFailed(reason: string): string;
    retry: string;
    /** Leaving the editor was asked with unsaved changes. */
    unsavedLeave: string;
  };
  /** Choosing the documents folder, when none is recognised in the project (ADR-012 D4). */
  documents: {
    title: string;
    question: string;
    choose: string;
    failed(reason: string): string;
  };
  picker: {
    title: string;
    parent: string;
    contains: string;
    noSubfolders: string;
    open: string;
    listFailed: string;
    openFailed(reason: string): string;
  };
  /** Why the server refused a request about the project or its folders (`ProjectErrorKind`). */
  errors: Record<ProjectErrorKind, string>;
  notation: NotationText;
}

export const MESSAGES: Record<Lang, Messages> = { it: IT, en: EN };

/**
 * Why a request failed, in the language of the texts `t` (Requirement 18): the server's code (`ErrorResponse`) in
 * words, or else the kind of failure. The server's English messages are never shown.
 */
export function failureReason(e: unknown, t: Messages): string {
  const reasons = t.graph.saveReasons;
  if (!(e instanceof HttpErrorResponse)) return reasons.server;
  const code = (e.error as Partial<ErrorResponse> | null)?.error;
  if (typeof code === 'string' && Object.hasOwn(t.errors, code))
    return t.errors[code as ProjectErrorKind];
  if (typeof code === 'string' && /^E[A-Z]+$/.test(code)) return t.warnings.reasons[code] ?? code;
  if (e.status === 0) return reasons.offline;
  return e.status >= 400 && e.status < 500 ? reasons.rejected : reasons.server;
}

/** The text of a warning in the language of the texts `t` (Requirements 14 and 18). */
export function warningText(
  w: Warning,
  t: Messages,
  formatNames: Record<string, string> = {},
  description?: FormatDescription,
): string {
  // A format's own warning has its text in its description, in the interface language (ADR-012 D3).
  if (w.format) return formatWarningText(w, description);
  if (w.kind === 'unreadable-file' || w.kind === 'watch-failed') {
    const text = t.warnings.kinds[w.kind] as (p: { reason: string }) => string;
    return text({ reason: t.warnings.reasons[w.params.reason] ?? w.params.reason });
  }
  // Formats are named by their name, not by their identifier.
  const name = (id: string) => formatNames[id] ?? id;
  if (w.kind === 'format-mismatch') {
    const { format, candidates } = w.params;
    return t.warnings.kinds[w.kind]({
      ...w.params,
      format: name(format),
      candidates: candidates.map(name),
    });
  }
  const text = t.warnings.kinds[w.kind] as (p: Warning['params']) => string;
  return text(w.params);
}

/**
 * The text of a format warning, from its description: `{name}` becomes the parameter's value. Without a text (a
 * description not read yet) the warning's kind stays, with the parameters.
 */
export function formatWarningText(w: FormatWarning, description?: FormatDescription): string {
  const written = description?.warnings[w.kind];
  const template =
    typeof written === 'string' ? written : written?.texts[String(w.params[written.by])];
  if (template === undefined) {
    const params = Object.entries(w.params).map(([k, v]) => `${k}: ${v}`);
    return params.length ? `${w.kind} (${params.join(', ')})` : w.kind;
  }
  return template.replace(/\{(\w+)\}/g, (all, name: string) =>
    name in w.params ? String(w.params[name]) : all,
  );
}

const STORAGE_KEY = 'visualspec.lang';

const isLang = (v: unknown): v is Lang => v === 'it' || v === 'en';

/** The initial language: the one chosen before, otherwise the browser's first one we know, otherwise English. */
export function initialLang(stored: string | null, preferred: readonly string[]): Lang {
  if (isLang(stored)) return stored;
  for (const p of preferred) {
    const base = p.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

/** The interface language: a signal, remembered in the browser and reflected on `<html lang>`. */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);
  private readonly storage = storage(this.document.defaultView);

  readonly lang = signal<Lang>(
    initialLang(read(this.storage), this.document.defaultView?.navigator.languages ?? []),
  );
  /** The texts of the current language. */
  readonly t = computed(() => MESSAGES[this.lang()]);

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.document.documentElement.lang = lang;
      try {
        this.storage?.setItem(STORAGE_KEY, lang);
      } catch {
        // Browser storage not available: the choice holds only for this page.
      }
    });
  }
}

function storage(w: Window | null): Storage | undefined {
  try {
    return w?.localStorage;
  } catch {
    return undefined;
  }
}

function read(s: Storage | undefined): string | null {
  try {
    return s?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}
