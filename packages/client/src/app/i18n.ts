import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type {
  FormatDescription,
  FormatWarning,
  Language,
  Warning,
  WarningKind,
  WarningParams,
} from '@visualspec/protocol';

/**
 * The interface languages (Requirement 18). The texts are in a dictionary read through a signal, so the language
 * changes without reloading the page: Angular's i18n (`$localize`) would produce one application per language instead.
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
    openFailed: string;
  };
  notation: NotationText;
}

const IT: Messages = {
  langName: 'Italiano',
  theme: { label: 'Tema', system: 'Tema del sistema', light: 'Tema chiaro', dark: 'Tema scuro' },
  serverUnreachable: 'server non raggiungibile',
  changeProject: 'Cambia progetto',
  changeProjectHint: 'Chiude questo progetto e torna alla scelta della cartella',
  serverNotResponding: 'Il server non risponde',
  back: '← Indietro',
  overviewContent: "Contenuto della vista d'insieme",
  modes: { graph: 'Grafo', document: 'Documento' },
  views: { all: "Vista d'insieme" },
  formats: {
    button: 'Formato',
    hint: 'Il formato dei documenti: scegli per cambiarlo',
    title: 'Formato dei documenti',
    question:
      'I documenti del progetto sono riconosciuti da più formati. Scegli quale usare: la scelta si salva in visualspec.settings.',
    change:
      'Scegli il formato con cui leggere i documenti: la scelta si salva in visualspec.settings.',
    current: 'in uso',
    choose: 'Usa questo formato',
    cancel: 'Annulla',
    none: 'Nessun altro formato riconosce i documenti del progetto.',
    failed: (reason) => `La scelta non si è potuta salvare: ${reason}`,
  },
  loading: 'Caricamento',
  loadingView: 'Caricamento della vista',
  viewNotFound: 'Vista non trovata',
  removedDocument: (path) => `Il documento ${path} non esiste più: torni alla vista iniziale`,
  removedView: (view) => `La vista ${view} non esiste più: torni alla vista iniziale`,
  dismiss: 'Chiudi',
  document: {
    notFound: 'Documento non trovato',
    showInGraph: 'Mostra nel grafo',
    diagram: 'Diagramma',
    editDiagram: 'Modifica',
  },
  detail: {
    label: "Dettaglio dell'elemento",
    close: 'Chiudi',
    resize: 'Larghezza del pannello di dettaglio',
    resizeHint: 'Trascina per allargare o restringere; doppio clic per la larghezza iniziale',
    openDocument: 'Apri nel documento',
    openView: 'Apri la sua vista',
    notFound: 'Elemento non trovato',
    date: 'Data',
    citation: 'Citazione',
    attributes: 'Attributi',
    outgoing: 'Relazioni in uscita',
    incoming: 'Relazioni in ingresso',
    none: 'Nessuna',
    subtree: (id) => `da ${id}.*`,
    unresolved: 'Riferimenti non risolti',
    proposed: 'Testo proposto da',
    warnings: 'Avvisi',
  },
  search: {
    label: 'Cerca negli elementi',
    placeholder: 'Cerca per nome, identificatore o testo…',
    none: 'Nessun risultato',
    results: (n) => (n === 1 ? '1 risultato' : `${n} risultati`),
    inFile: 'Contiene risultati della ricerca',
    clear: 'Cancella la ricerca',
  },
  filters: {
    button: 'Filtri',
    label: 'Filtri della vista',
    kinds: 'Tipo di elemento',
    status: 'Stato',
    unset: 'non indicato',
    relations: 'Tipo di relazione',
    citations: 'Citazioni',
    show: 'Mostra',
    external: 'Nodi esterni',
    incoming: 'Relazioni in ingresso',
    reset: 'Ripristina',
  },
  warnings: {
    button: (n) => (n === 1 ? '1 avviso' : `${n} avvisi`),
    title: 'Avvisi',
    none: 'Nessun avviso',
    project: 'Progetto',
    line: (n) => `riga ${n}`,
    kinds: {
      'duplicate-requirement': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'duplicate-adr': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'duplicate-plan': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'duplicate-decision': (p) => duplicateIt(p.id, undefined, 'la prima'),
      'discontinuous-list': (p) =>
        `L'elenco numerato non riprende la numerazione delle decisioni (dopo D${p.after}): le sue voci non sono decisioni`,
      'unresolved-reference': (p) => `${p.target} non esiste: il riferimento non è risolto`,
      'invalid-encoding': () =>
        'Il file contiene sequenze UTF-8 non valide: i caratteri sono stati sostituiti',
      'unreadable-file': (p) => `Il file non si può leggere: ${p.reason}`,
      'internal-error': (p) => `Errore interno nella lettura del documento: ${p.reason}`,
      'invalid-layout-line': () => 'Riga del layout non valida: resta nel file, ma non viene usata',
      'duplicate-layout-entry': (p) =>
        `${p.key} ha già una voce nel layout della vista ${p.view}: vale la prima`,
      'watch-failed': (p) =>
        `Impossibile osservare la cartella (${p.reason}): le viste non si aggiornano da sole`,
      'documents-folder-opened': (p) =>
        `Hai aperto la cartella dei documenti (${p.folder}/): apri la cartella del progetto che la contiene, dove stanno layout e impostazioni`,
      'missing-documents-folder': (p) =>
        `La cartella dei documenti indicata nelle impostazioni (${p.folder}) non esiste: si è aperta la cartella del progetto`,
      'ignored-file': (p) =>
        `Questo file non si usa più: layout e impostazioni del progetto stanno in ${p.expected}. Spostalo lì, o eliminalo`,
      'invalid-settings': (p) =>
        p.format
          ? `visualspec.settings indica un formato che non si può usare qui (${p.format}): i documenti sono riconosciuti da soli`
          : 'visualspec.settings non è valido: i documenti sono riconosciuti da soli',
      'format-mismatch': (p) =>
        `I documenti sono riconosciuti da ${p.candidates.join(', ')}, ma resta in uso ${p.format}${p.saved ? ', salvato nelle impostazioni' : ''}: scegli per cambiare`,
    },
    reasons: {
      EACCES: 'permesso negato',
      EPERM: 'permesso negato',
      ENOENT: 'il file non esiste più',
      EISDIR: 'è una cartella',
      EMFILE: 'troppi file aperti',
      EEXIST: 'il file esiste già',
      EILSEQ: 'il file contiene sequenze UTF-8 non valide',
      ENOSPC: 'limite dei file osservati raggiunto',
    },
  },
  files: {
    filter: 'Filtra i file',
    empty: 'Nessun file',
    label: 'File del progetto',
    warnings: (n) => (n === 1 ? '1 avviso' : `${n} avvisi`),
    newDiagram: 'Nuovo diagramma',
    newDiagramPath: 'Percorso del nuovo diagramma',
    newDiagramName: 'diagramma.mermaid',
    create: 'Crea',
    cancel: 'Annulla',
    createFailed: (reason) => `Diagramma non creato: ${reason}`,
    invalidPath: 'percorso non valido (un file .mermaid in una cartella non nascosta)',
    resize: "Larghezza dell'elenco dei file",
    resizeHint: 'Trascina per allargare o restringere; doppio clic per la larghezza iniziale',
  },
  graph: {
    zoomOut: 'Riduci',
    zoomIn: 'Ingrandisci',
    fit: 'Adatta',
    layoutFailed: 'Impossibile disporre la vista',
    layout: 'Layout',
    layoutModes: {
      manual: {
        short: 'manuale',
        name: 'Layout manuale',
        hint: 'Fissa la vista così com’è: le posizioni restano finché non le cambi',
      },
      up: {
        short: 'auto ↑',
        name: 'Layout automatico verso l’alto',
        hint: 'Dispone la vista dal basso verso l’alto, con le frecce che salgono; dimentica le posizioni salvate',
      },
      right: {
        short: 'auto →',
        name: 'Layout automatico verso destra',
        hint: 'Dispone la vista da sinistra a destra; dimentica le posizioni salvate',
      },
      down: {
        short: 'auto ↓',
        name: 'Layout automatico verso il basso',
        hint: 'Dispone la vista dall’alto in basso; dimentica le posizioni salvate',
      },
    },
    removeOrphans: (n) => (n === 1 ? 'Elimina 1 voce orfana' : `Elimina ${n} voci orfane`),
    removeOrphansHint:
      'Toglie dal layout le posizioni di elementi e collegamenti che non esistono più, in tutte le viste',
    route: 'Percorso del collegamento',
    straight: 'Diretto',
    orthogonal: 'Ortogonale',
    linkHint:
      'Trascina gli snodi o le estremità; clic sulla linea per aggiungere uno snodo, doppio clic per toglierlo',
    saveFailed: (reason) => `Layout non salvato: ${reason}`,
    saveReasons: {
      offline: 'il server non risponde',
      stale: 'la vista o il progetto non sono più aperti sul server',
      rejected: 'il server ha rifiutato la richiesta',
      server: 'errore del server',
    },
    saving: 'Salvataggio…',
    saved: 'Salvato',
  },
  diagramEditor: {
    title: 'Editor dei diagrammi',
    loading: 'Caricamento…',
    saving: 'Salvataggio…',
    saved: 'Salvato',
    close: 'Chiudi l’editor',
    conflicts: {
      'diagram-changed':
        'Il diagramma è cambiato sul disco mentre lo modificavi: le tue ultime modifiche non sono state salvate.',
      'diagram-external':
        'Il diagramma è cambiato sul disco e hai modifiche non ancora salvate: scegli quale versione tenere.',
      'diagram-missing':
        'Il blocco non si ritrova più nel documento: le modifiche non sono state salvate.',
      'diagram-invalid':
        'Il testo contiene la riga che chiude il blocco nel documento: non è stato salvato.',
    },
    useDisk: 'Usa la versione sul disco',
    keepMine: 'Tieni la mia versione',
    saveFailed: (reason) => `Diagramma non salvato: ${reason}`,
    readFailed: (reason) => `Diagramma non letto: ${reason}`,
    retry: 'Riprova',
    unsavedLeave:
      'Le modifiche non sono salvate. Risolvi il problema indicato, oppure ripeti il comando per uscire comunque e perderle.',
  },
  documents: {
    title: 'Cartella dei documenti',
    question:
      'Nel progetto non ci sono le cartelle spec/ o openspec/ e non si riconoscono documenti. Scegli la cartella che contiene requisiti e decisioni: la scelta si salva in visualspec.settings.',
    choose: 'Usa questa cartella',
    failed: (reason) => `La scelta non si è potuta salvare: ${reason}`,
  },
  picker: {
    title: 'Scegli la cartella del progetto',
    parent: 'Cartella superiore',
    contains: 'contiene',
    noSubfolders: 'Nessuna sottocartella',
    open: 'Apri questa cartella',
    listFailed: 'Impossibile elencare la cartella',
    openFailed: 'Impossibile aprire la cartella',
  },
  notation: {
    lang: 'it',
    children: (n) => `+ ${n} ${n === 1 ? 'figlio' : 'figli'}`,
    progress: (done, total) => `${done} di ${total} fatti`,
  },
};

function duplicateIt(id: string, first: WarningParams['duplicate-adr']['first'], wins: string) {
  return first
    ? `${id} è già definito in ${first.path} (riga ${first.line}): vale quello`
    : `${id} compare più volte nel file: vale ${wins}`;
}

function duplicateEn(id: string, first: WarningParams['duplicate-adr']['first']) {
  return first
    ? `${id} is already defined in ${first.path} (line ${first.line}): that one applies`
    : `${id} appears more than once in the file: the first one applies`;
}

const EN: Messages = {
  langName: 'English',
  theme: { label: 'Theme', system: 'System theme', light: 'Light theme', dark: 'Dark theme' },
  serverUnreachable: 'server unreachable',
  changeProject: 'Change project',
  changeProjectHint: 'Closes this project and goes back to choosing the folder',
  serverNotResponding: 'The server is not responding',
  back: '← Back',
  overviewContent: 'Overview content',
  modes: { graph: 'Graph', document: 'Document' },
  views: { all: 'Overview' },
  formats: {
    button: 'Format',
    hint: 'The document format: choose to change it',
    title: 'Document format',
    question:
      'The project documents are recognised by more than one format. Choose which one to use: the choice is saved in visualspec.settings.',
    change:
      'Choose the format used to read the documents: the choice is saved in visualspec.settings.',
    current: 'in use',
    choose: 'Use this format',
    cancel: 'Cancel',
    none: 'No other format recognises the project documents.',
    failed: (reason) => `The choice could not be saved: ${reason}`,
  },
  loading: 'Loading',
  loadingView: 'Loading the view',
  viewNotFound: 'View not found',
  removedDocument: (path) => `The document ${path} no longer exists: back to the initial view`,
  removedView: (view) => `The view ${view} no longer exists: back to the initial view`,
  dismiss: 'Close',
  document: {
    notFound: 'Document not found',
    showInGraph: 'Show in the graph',
    diagram: 'Diagram',
    editDiagram: 'Edit',
  },
  detail: {
    label: 'Element detail',
    close: 'Close',
    resize: 'Detail panel width',
    resizeHint: 'Drag to widen or narrow; double-click for the initial width',
    openDocument: 'Open in the document',
    openView: 'Open its view',
    notFound: 'Element not found',
    date: 'Date',
    citation: 'Citation',
    attributes: 'Attributes',
    outgoing: 'Outgoing relations',
    incoming: 'Incoming relations',
    none: 'None',
    subtree: (id) => `from ${id}.*`,
    unresolved: 'Unresolved references',
    proposed: 'Text proposed by',
    warnings: 'Warnings',
  },
  search: {
    label: 'Search the elements',
    placeholder: 'Search by name, ID or text…',
    none: 'No results',
    results: (n) => (n === 1 ? '1 result' : `${n} results`),
    inFile: 'Contains search results',
    clear: 'Clear the search',
  },
  filters: {
    button: 'Filters',
    label: 'View filters',
    kinds: 'Element type',
    status: 'Status',
    unset: 'not set',
    relations: 'Relation type',
    citations: 'Citations',
    show: 'Show',
    external: 'External nodes',
    incoming: 'Incoming relations',
    reset: 'Reset',
  },
  warnings: {
    button: (n) => (n === 1 ? '1 warning' : `${n} warnings`),
    title: 'Warnings',
    none: 'No warnings',
    project: 'Project',
    line: (n) => `line ${n}`,
    kinds: {
      'duplicate-requirement': (p) => duplicateEn(p.id, p.first),
      'duplicate-adr': (p) => duplicateEn(p.id, p.first),
      'duplicate-plan': (p) => duplicateEn(p.id, p.first),
      'duplicate-decision': (p) => duplicateEn(p.id, undefined),
      'discontinuous-list': (p) =>
        `The numbered list does not continue the decision numbering (after D${p.after}): its items are not decisions`,
      'unresolved-reference': (p) => `${p.target} does not exist: the reference is unresolved`,
      'invalid-encoding': () =>
        'The file contains invalid UTF-8 sequences: the characters were replaced',
      'unreadable-file': (p) => `The file cannot be read: ${p.reason}`,
      'internal-error': (p) => `Internal error while reading the document: ${p.reason}`,
      'invalid-layout-line': () => 'Invalid layout line: it stays in the file but is not used',
      'duplicate-layout-entry': (p) =>
        `${p.key} already has an entry in the layout of view ${p.view}: the first one applies`,
      'watch-failed': (p) =>
        `Unable to watch the folder (${p.reason}): the views do not update by themselves`,
      'documents-folder-opened': (p) =>
        `You opened the documents folder (${p.folder}/): open the project folder that contains it, where the layout and settings are kept`,
      'missing-documents-folder': (p) =>
        `The documents folder named in the settings (${p.folder}) does not exist: the project folder was opened`,
      'ignored-file': (p) =>
        `This file is no longer used: the project's layout and settings are in ${p.expected}. Move it there, or delete it`,
      'invalid-settings': (p) =>
        p.format
          ? `visualspec.settings names a format that cannot be used here (${p.format}): the documents are recognised automatically`
          : 'visualspec.settings is not valid: the documents are recognised automatically',
      'format-mismatch': (p) =>
        `The documents are recognised by ${p.candidates.join(', ')}, but ${p.format} stays in use${p.saved ? ', as saved in the settings' : ''}: choose to change`,
    },
    reasons: {
      EACCES: 'permission denied',
      EPERM: 'permission denied',
      ENOENT: 'the file no longer exists',
      EISDIR: 'it is a folder',
      EMFILE: 'too many open files',
      EEXIST: 'the file already exists',
      EILSEQ: 'the file contains invalid UTF-8 sequences',
      ENOSPC: 'limit of watched files reached',
    },
  },
  files: {
    filter: 'Filter files',
    empty: 'No files',
    label: 'Project files',
    warnings: (n) => (n === 1 ? '1 warning' : `${n} warnings`),
    newDiagram: 'New diagram',
    newDiagramPath: 'Path of the new diagram',
    newDiagramName: 'diagram.mermaid',
    create: 'Create',
    cancel: 'Cancel',
    createFailed: (reason) => `Diagram not created: ${reason}`,
    invalidPath: 'invalid path (a .mermaid file in a folder that is not hidden)',
    resize: 'File list width',
    resizeHint: 'Drag to widen or narrow; double-click for the initial width',
  },
  graph: {
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fit: 'Fit',
    layoutFailed: 'Unable to lay out the view',
    layout: 'Layout',
    layoutModes: {
      manual: {
        short: 'manual',
        name: 'Manual layout',
        hint: 'Fixes the view as it is: positions stay until you change them',
      },
      up: {
        short: 'auto ↑',
        name: 'Automatic layout upwards',
        hint: 'Lays out the view from bottom to top, with arrows pointing up; forgets the saved positions',
      },
      right: {
        short: 'auto →',
        name: 'Automatic layout to the right',
        hint: 'Lays out the view from left to right; forgets the saved positions',
      },
      down: {
        short: 'auto ↓',
        name: 'Automatic layout downwards',
        hint: 'Lays out the view from top to bottom; forgets the saved positions',
      },
    },
    removeOrphans: (n) => (n === 1 ? 'Remove 1 orphan entry' : `Remove ${n} orphan entries`),
    removeOrphansHint:
      'Removes from the layout the positions of elements and links that no longer exist, in every view',
    route: 'Link route',
    straight: 'Straight',
    orthogonal: 'Orthogonal',
    linkHint: 'Drag the bends or the ends; click the line to add a bend, double-click to remove it',
    saveFailed: (reason) => `Layout not saved: ${reason}`,
    saveReasons: {
      offline: 'the server does not respond',
      stale: 'the view or the project is no longer open on the server',
      rejected: 'the server rejected the request',
      server: 'server error',
    },
    saving: 'Saving…',
    saved: 'Saved',
  },
  diagramEditor: {
    title: 'Diagram editor',
    loading: 'Loading…',
    saving: 'Saving…',
    saved: 'Saved',
    close: 'Close the editor',
    conflicts: {
      'diagram-changed':
        'The diagram changed on disk while you were editing it: your latest changes were not saved.',
      'diagram-external':
        'The diagram changed on disk and you have unsaved changes: choose which version to keep.',
      'diagram-missing':
        'The block can no longer be found in the document: the changes were not saved.',
      'diagram-invalid':
        'The text contains the line that closes the block in the document: it was not saved.',
    },
    useDisk: 'Use the version on disk',
    keepMine: 'Keep my version',
    saveFailed: (reason) => `Diagram not saved: ${reason}`,
    readFailed: (reason) => `Diagram not read: ${reason}`,
    retry: 'Retry',
    unsavedLeave:
      'The changes are not saved. Solve the problem shown, or repeat the command to leave anyway and lose them.',
  },
  documents: {
    title: 'Documents folder',
    question:
      'The project has no spec/ or openspec/ folder and no documents are recognised. Choose the folder that holds the requirements and decisions: the choice is saved in visualspec.settings.',
    choose: 'Use this folder',
    failed: (reason) => `The choice could not be saved: ${reason}`,
  },
  picker: {
    title: 'Choose the project folder',
    parent: 'Parent folder',
    contains: 'contains',
    noSubfolders: 'No subfolders',
    open: 'Open this folder',
    listFailed: 'Unable to list the folder',
    openFailed: 'Unable to open the folder',
  },
  notation: {
    lang: 'en',
    children: (n) => `+ ${n} ${n === 1 ? 'child' : 'children'}`,
    progress: (done, total) => `${done} of ${total} done`,
  },
};

export const MESSAGES: Record<Lang, Messages> = { it: IT, en: EN };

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
  /** I testi della lingua attuale. */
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
