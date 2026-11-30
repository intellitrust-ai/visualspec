import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type {
  FormatType,
  Language,
  Priority,
  RelationRole,
  Status,
  Warning,
  WarningKind,
  WarningParams,
} from '@visualspec/protocol';
import type { KindOption } from './filters/filters';

/**
 * Le lingue dell'interfaccia (Requisito 18). I testi sono in un dizionario letto tramite un signal, così si cambia
 * lingua senza ricaricare la pagina: l'i18n di Angular (`$localize`) produrrebbe invece un'applicazione per lingua.
 */
export type Lang = Language;

export const LANGS: readonly Lang[] = ['it', 'en'];

/** I testi delle etichette dei nodi e dei collegamenti, usati da `notation.ts`. */
export interface NotationText {
  /** La lingua dei testi: sceglie il nome di una relazione che il formato dà nelle due lingue. */
  lang: Lang;
  status: Record<Status, string>;
  /** Il contrassegno della priorità di un requisito, es. "priorità alta". */
  priority(p: Priority): string;
  decisions(n: number): string;
  children(n: number): string;
  /**
   * Il nome di ogni ruolo di relazione (ADR-012 D2), per le relazioni con un nome noto; per le altre si usa il nome che
   * dà il formato nelle due lingue, o il nome scritto (`relationLabel` in `notation.ts`).
   */
  relation: Record<RelationRole, string>;
  /**
   * Il tipo del formato di un nodo, mostrato quando il progetto usa più formati (ADR-012 D2); senza, il nodo non lo
   * mostra.
   */
  formatType?: (type: FormatType) => string;
}

export interface Messages {
  langName: string;
  /** Il selettore del tema (Requisito 19). */
  theme: { label: string; system: string; light: string; dark: string };
  /** Chiude il progetto e torna al selettore della cartella (Requisito 7). */
  changeProject: string;
  changeProjectHint: string;
  serverUnreachable: string;
  serverNotResponding: string;
  back: string;
  overviewContent: string;
  modes: { graph: string; document: string };
  /** I nomi delle viste dell'applicazione; quelli delle viste di raccolta li dà il loro formato (ADR-012 D3). */
  views: Record<string, string>;
  /** I formati dei documenti (Requisito 20.3): quelli in uso, la domanda all'apertura e il comando per cambiarli. */
  formats: {
    /**
     * Il pulsante con il formato in uso, che apre la scelta: una combinazione come `OpenSpec + architecture-centric`
     * conta come un formato solo.
     */
    button: string;
    hint: string;
    title: string;
    /** Il riconoscimento è ambiguo: si chiede prima di mostrare il progetto. */
    question: string;
    /** Il comando per cambiare i formati. */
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
  /** Il documento o la vista mostrati sono stati eliminati sul disco (ADR-008 D4). */
  removedDocument(path: string): string;
  removedView(view: string): string;
  dismiss: string;
  document: {
    notFound: string;
    showInGraph: string;
    /** Il segnaposto di un diagramma, finché non si disegna al suo posto (PLAN-1, tappa 7). */
    diagram: string;
    /** Il comando che apre un blocco di diagramma nell'editor (ADR-004 D1). */
    editDiagram: string;
  };
  detail: {
    label: string;
    close: string;
    /** La maniglia che allarga o restringe il pannello (Requisito 10). */
    resize: string;
    resizeHint: string;
    openDocument: string;
    openView: string;
    notFound: string;
    /** Il formato dell'elemento (ADR-012 D2). */
    format: string;
    date: string;
    superseded: string;
    parent: string;
    children: string;
    decisions: string;
    adr: string;
    attributes: string;
    outgoing: string;
    incoming: string;
    none: string;
    /** Una relazione nata da un riferimento `Req-N.*` (format-archcentric.md, sezione 6.3). */
    subtree(id: string): string;
    unresolved: string;
    /** Il testo che un cambiamento propone per l'elemento (Requisito 22.2), seguito dal cambiamento. */
    proposed: string;
    warnings: string;
  };
  search: {
    label: string;
    placeholder: string;
    none: string;
    results(n: number): string;
    /** Il contrassegno, nell'elenco dei file, dei documenti che contengono risultati. */
    inFile: string;
    clear: string;
  };
  filters: {
    button: string;
    label: string;
    kinds: string;
    kind: Record<KindOption, string>;
    priority: string;
    priorities: Record<Priority, string>;
    status: string;
    /** Il valore "non indicato" dei filtri per priorità e per stato (Requisito 11). */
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
    /** Il testo di ogni tipo di avviso (Requisito 14), dai suoi parametri. */
    kinds: { [K in WarningKind]: (p: WarningParams[K]) => string };
    /** I motivi per cui un file non si legge, dal codice dell'errore del sistema. */
    reasons: Record<string, string>;
  };
  files: {
    filter: string;
    empty: string;
    label: string;
    warnings(n: number): string;
    /** Il comando che crea un file di diagramma (Requisito 15). */
    newDiagram: string;
    newDiagramPath: string;
    /** Il nome proposto per un diagramma nuovo. */
    newDiagramName: string;
    create: string;
    cancel: string;
    createFailed(reason: string): string;
    invalidPath: string;
    /** La maniglia che allarga o restringe l'elenco dei file. */
    resize: string;
    resizeHint: string;
  };
  graph: {
    zoomOut: string;
    zoomIn: string;
    fit: string;
    layoutFailed: string;
    /**
     * Il modo del layout della vista (Requisito 5.1; ADR-007 D2): manuale, oppure automatico in una direzione. `short`
     * è il testo del pulsante, `name` il nome per le tecnologie assistive, `hint` la spiegazione.
     */
    layout: string;
    layoutModes: Record<
      'manual' | 'up' | 'right' | 'down',
      { short: string; name: string; hint: string }
    >;
    /** Elimina le voci di layout di elementi che non esistono più (Requisito 5.1). */
    removeOrphans(n: number): string;
    removeOrphansHint: string;
    /** Il percorso del collegamento selezionato (Requisito 5). */
    route: string;
    straight: string;
    orthogonal: string;
    linkHint: string;
    saveFailed(reason: string): string;
    /** Il motivo di un salvataggio non riuscito che non è un errore del sistema (`SaveFailure` in `layout-store.ts`). */
    saveReasons: { offline: string; stale: string; rejected: string; server: string };
    saving: string;
    saved: string;
  };
  /** L'editor dei diagrammi (ADR-004; Requisiti 13 e 15). */
  diagramEditor: {
    title: string;
    loading: string;
    saving: string;
    saved: string;
    close: string;
    conflicts: Record<
      'diagramma-cambiato' | 'diagramma-mancante' | 'diagramma-non-valido' | 'diagramma-esterno',
      string
    >;
    useDisk: string;
    keepMine: string;
    saveFailed(reason: string): string;
    /** Il diagramma non si è potuto leggere dal server. */
    readFailed(reason: string): string;
    retry: string;
    /** Si è chiesto di lasciare l'editor con modifiche non salvate. */
    unsavedLeave: string;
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
    format: 'Formato',
    date: 'Data',
    superseded: 'superato',
    parent: 'Requisito padre',
    children: 'Requisiti figli',
    decisions: 'Decisioni',
    adr: 'ADR',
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
    kind: { requirement: 'Requisito', decision: 'Decisione', change: 'Piano' },
    priority: 'Priorità',
    priorities: { alta: 'alta', media: 'media', bassa: 'bassa' },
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
      'titolo-non-riconosciuto': (p) =>
        `"${p.heading}" non è il titolo di ${p.expected === 'adr' ? 'un ADR con il suo numero' : 'un requisito'}: la sezione è ignorata`,
      'titolo-mancante': (p) => `Il file di ${p.id} non ha un titolo di livello 1`,
      'numero-diverso': (p) =>
        `Il titolo indica ${p.title}, il nome del file ${p.file}: vale ${p.file}`,
      'titolo-livello-1-in-piu': (p) =>
        `Titolo di livello 1 in più ("${p.heading}"): è trattato come titolo di livello 2`,
      'figlio-fuori-dal-file': (p) =>
        `${p.id} non è un discendente di ${p.file}, che dà il nome al file`,
      'valore-non-riconosciuto': (p) =>
        `${p.attribute === 'status' ? 'Stato' : 'Priorità'} non riconosciuto: "${p.value}"`,
      'requisito-duplicato': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'adr-duplicato': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'piano-duplicato': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'decisione-duplicata': (p) => duplicateIt(p.id, undefined, 'la prima'),
      'elenco-non-continuo': (p) =>
        `L'elenco numerato non riprende la numerazione delle decisioni (dopo D${p.after}): le sue voci non sono decisioni`,
      'requisiti-mancanti': () => 'Nessun requisito trovato nella cartella delle specifiche',
      'adr-mancanti': () => 'Nessun ADR trovato nella cartella delle specifiche',
      'riferimento-non-risolto': (p) => `${p.target} non esiste: il riferimento non è risolto`,
      'codifica-non-valida': () =>
        'Il file contiene sequenze UTF-8 non valide: i caratteri sono stati sostituiti',
      'file-non-leggibile': (p) => `Il file non si può leggere: ${p.reason}`,
      'errore-interno': (p) => `Errore interno nella lettura del documento: ${p.reason}`,
      'layout-riga-non-valida': () =>
        'Riga del layout non valida: resta nel file, ma non viene usata',
      'layout-voce-duplicata': (p) =>
        `${p.key} ha già una voce nel layout della vista ${p.view}: vale la prima`,
      'osservazione-non-riuscita': (p) =>
        `Impossibile osservare la cartella (${p.reason}): le viste non si aggiornano da sole`,
      'elemento-duplicato': (p) => duplicateIt(p.id, p.first, 'il primo'),
      'file-di-due-formati': (p) =>
        `Il file è riconosciuto da ${p.first} e da ${p.second}: vale ${p.first}`,
      'impostazioni-non-valide': (p) =>
        p.format
          ? `visualspec.settings indica un formato che non si può usare qui (${p.format}): i documenti sono riconosciuti da soli`
          : 'visualspec.settings non è valido: i documenti sono riconosciuti da soli',
      'formato-diverso': (p) =>
        p.format
          ? `I documenti sono riconosciuti da ${p.candidates.join(', ')}, ma resta in uso ${p.format}${p.saved ? ', salvato nelle impostazioni' : ''}: scegli per cambiare`
          : `I documenti sono riconosciuti da più formati (${p.candidates.join(', ')}): scegli quale usare`,
      'cambiamento-duplicato': (p) => `La change ${p.name} c'è già in ${p.first.path}: vale quella`,
      'rinomina-incompleta': (p) =>
        p.missing === 'to'
          ? `La rinomina di "${p.name}" non ha il TO con il nome nuovo: è ignorata`
          : `La rinomina verso "${p.name}" non ha il FROM con il nome di prima: è ignorata`,
      'requisito-fuori-da-operazione': (p) =>
        `Il requisito "${p.name}" non è in una sezione ADDED, MODIFIED, REMOVED o RENAMED: è ignorato`,
      'scenario-livello-errato': (p) =>
        `Lo scenario "${p.name}" ha un titolo di livello ${p.level}: OpenSpec riconosce solo #### Scenario:`,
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
      'diagramma-cambiato':
        'Il diagramma è cambiato sul disco mentre lo modificavi: le tue ultime modifiche non sono state salvate.',
      'diagramma-esterno':
        'Il diagramma è cambiato sul disco e hai modifiche non ancora salvate: scegli quale versione tenere.',
      'diagramma-mancante':
        'Il blocco non si ritrova più nel documento: le modifiche non sono state salvate.',
      'diagramma-non-valido':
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
    status: {
      proposto: 'proposto',
      accettato: 'accettato',
      'in corso': 'in corso',
      implementato: 'implementato',
      rifiutato: 'rifiutato',
      deprecato: 'deprecato',
      superato: 'superato',
    },
    priority: (p) => `priorità ${p}`,
    decisions: (n) => (n === 1 ? '1 decisione' : `${n} decisioni`),
    children: (n) => `+ ${n} ${n === 1 ? 'figlio' : 'figli'}`,
    relation: {
      related: 'Correlato',
      'depends-on': 'Presuppone',
      satisfies: 'Soddisfa',
      implements: 'Realizza',
      'derives-from': 'Deriva da',
      refines: 'Raffina',
      supersedes: 'Sostituisce',
      'superseded-by': 'Sostituito da',
      citation: 'Citazione',
      containment: 'Contenimento',
      modifies: 'Modifica',
    },
  },
};

function duplicateIt(id: string, first: WarningParams['adr-duplicato']['first'], wins: string) {
  return first
    ? `${id} è già definito in ${first.path} (riga ${first.line}): vale quello`
    : `${id} compare più volte nel file: vale ${wins}`;
}

function duplicateEn(id: string, first: WarningParams['adr-duplicato']['first']) {
  return first
    ? `${id} is already defined in ${first.path} (line ${first.line}): that one applies`
    : `${id} appears more than once in the file: the first one applies`;
}

const PRIORITY_EN: Record<Priority, string> = { alta: 'high', media: 'medium', bassa: 'low' };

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
    format: 'Format',
    date: 'Date',
    superseded: 'superseded',
    parent: 'Parent requirement',
    children: 'Child requirements',
    decisions: 'Decisions',
    adr: 'ADR',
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
    kind: { requirement: 'Requirement', decision: 'Decision', change: 'Plan' },
    priority: 'Priority',
    priorities: PRIORITY_EN,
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
      'titolo-non-riconosciuto': (p) =>
        `"${p.heading}" is not the heading of ${p.expected === 'adr' ? 'a numbered ADR' : 'a requirement'}: the section is ignored`,
      'titolo-mancante': (p) => `The file of ${p.id} has no level-1 heading`,
      'numero-diverso': (p) =>
        `The heading says ${p.title}, the file name ${p.file}: ${p.file} applies`,
      'titolo-livello-1-in-piu': (p) =>
        `Extra level-1 heading ("${p.heading}"): it is treated as a level-2 heading`,
      'figlio-fuori-dal-file': (p) =>
        `${p.id} is not a descendant of ${p.file}, which names the file`,
      'valore-non-riconosciuto': (p) =>
        `Unrecognized ${p.attribute === 'status' ? 'status' : 'priority'}: "${p.value}"`,
      'requisito-duplicato': (p) => duplicateEn(p.id, p.first),
      'adr-duplicato': (p) => duplicateEn(p.id, p.first),
      'piano-duplicato': (p) => duplicateEn(p.id, p.first),
      'decisione-duplicata': (p) => duplicateEn(p.id, undefined),
      'elenco-non-continuo': (p) =>
        `The numbered list does not continue the decision numbering (after D${p.after}): its items are not decisions`,
      'requisiti-mancanti': () => 'No requirements found in the specification folder',
      'adr-mancanti': () => 'No ADRs found in the specification folder',
      'riferimento-non-risolto': (p) => `${p.target} does not exist: the reference is unresolved`,
      'codifica-non-valida': () =>
        'The file contains invalid UTF-8 sequences: the characters were replaced',
      'file-non-leggibile': (p) => `The file cannot be read: ${p.reason}`,
      'errore-interno': (p) => `Internal error while reading the document: ${p.reason}`,
      'layout-riga-non-valida': () => 'Invalid layout line: it stays in the file but is not used',
      'layout-voce-duplicata': (p) =>
        `${p.key} already has an entry in the layout of view ${p.view}: the first one applies`,
      'osservazione-non-riuscita': (p) =>
        `Unable to watch the folder (${p.reason}): the views do not update by themselves`,
      'elemento-duplicato': (p) => duplicateEn(p.id, p.first),
      'file-di-due-formati': (p) =>
        `The file is recognised by ${p.first} and by ${p.second}: ${p.first} is used`,
      'impostazioni-non-valide': (p) =>
        p.format
          ? `visualspec.settings names a format that cannot be used here (${p.format}): the documents are recognised automatically`
          : 'visualspec.settings is not valid: the documents are recognised automatically',
      'formato-diverso': (p) =>
        p.format
          ? `The documents are recognised by ${p.candidates.join(', ')}, but ${p.format} stays in use${p.saved ? ', as saved in the settings' : ''}: choose to change`
          : `The documents are recognised by more than one format (${p.candidates.join(', ')}): choose which one to use`,
      'cambiamento-duplicato': (p) =>
        `The change ${p.name} already exists in ${p.first.path}: that one applies`,
      'rinomina-incompleta': (p) =>
        p.missing === 'to'
          ? `The rename of "${p.name}" has no TO with the new name: it is ignored`
          : `The rename to "${p.name}" has no FROM with the previous name: it is ignored`,
      'requisito-fuori-da-operazione': (p) =>
        `The requirement "${p.name}" is not in an ADDED, MODIFIED, REMOVED or RENAMED section: it is ignored`,
      'scenario-livello-errato': (p) =>
        `The scenario "${p.name}" has a level-${p.level} heading: OpenSpec only recognises #### Scenario:`,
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
      'diagramma-cambiato':
        'The diagram changed on disk while you were editing it: your latest changes were not saved.',
      'diagramma-esterno':
        'The diagram changed on disk and you have unsaved changes: choose which version to keep.',
      'diagramma-mancante':
        'The block can no longer be found in the document: the changes were not saved.',
      'diagramma-non-valido':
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
    status: {
      proposto: 'proposed',
      accettato: 'accepted',
      'in corso': 'in progress',
      implementato: 'implemented',
      rifiutato: 'rejected',
      deprecato: 'deprecated',
      superato: 'superseded',
    },
    priority: (p) => `${PRIORITY_EN[p]} priority`,
    decisions: (n) => (n === 1 ? '1 decision' : `${n} decisions`),
    children: (n) => `+ ${n} ${n === 1 ? 'child' : 'children'}`,
    relation: {
      related: 'Related',
      'depends-on': 'Depends on',
      satisfies: 'Satisfies',
      implements: 'Implements',
      'derives-from': 'Derives from',
      refines: 'Refines',
      supersedes: 'Supersedes',
      'superseded-by': 'Superseded by',
      citation: 'Citation',
      containment: 'Containment',
      modifies: 'Modifies',
    },
  },
};

export const MESSAGES: Record<Lang, Messages> = { it: IT, en: EN };

/** Il testo di un avviso nella lingua dei testi `t` (Requisiti 14 e 18). */
export function warningText(
  w: Warning,
  t: Messages,
  formatNames: Record<string, string> = {},
): string {
  if (w.kind === 'file-non-leggibile' || w.kind === 'osservazione-non-riuscita') {
    const text = t.warnings.kinds[w.kind] as (p: { reason: string }) => string;
    return text({ reason: t.warnings.reasons[w.params.reason] ?? w.params.reason });
  }
  // I formati si nominano con il loro nome, non con l'identificatore.
  const name = (id: string) => formatNames[id] ?? id;
  if (w.kind === 'formato-diverso') {
    const { format, candidates } = w.params;
    return t.warnings.kinds[w.kind]({
      ...w.params,
      ...(format ? { format: name(format) } : {}),
      candidates: candidates.map(name),
    });
  }
  if (w.kind === 'file-di-due-formati') {
    return t.warnings.kinds[w.kind]({ first: name(w.params.first), second: name(w.params.second) });
  }
  const text = t.warnings.kinds[w.kind] as (p: Warning['params']) => string;
  return text(w.params);
}

const STORAGE_KEY = 'visualspec.lang';

const isLang = (v: unknown): v is Lang => v === 'it' || v === 'en';

/** La lingua iniziale: quella scelta in precedenza, altrimenti la prima del browser che conosciamo, altrimenti l'inglese. */
export function initialLang(stored: string | null, preferred: readonly string[]): Lang {
  if (isLang(stored)) return stored;
  for (const p of preferred) {
    const base = p.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

/** La lingua dell'interfaccia: un signal, ricordato nel browser e riportato su `<html lang>`. */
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
        // Archivio del browser non disponibile: la scelta vale solo per questa pagina.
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
