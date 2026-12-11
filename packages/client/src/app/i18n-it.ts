// The Italian texts of the interface (Requirement 18). Format terms come from the format description.

import type { WarningParams } from '@visualspec/protocol';
import type { Messages } from './i18n';

function duplicateIt(id: string, first: WarningParams['duplicate-adr']['first'], wins: string) {
  return first
    ? `${id} è già definito in ${first.path} (riga ${first.line}): vale quello`
    : `${id} compare più volte nel file: vale ${wins}`;
}

export const IT: Messages = {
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
    openFailed: (reason) => `Impossibile aprire la cartella: ${reason}`,
  },
  errors: {
    'not-a-folder': 'non è una cartella',
    'unreadable-folder': 'la cartella non si può leggere',
    'invalid-folder': 'la cartella non è valida',
    'outside-project': 'la cartella non è nel progetto',
    'invalid-format': 'formato sconosciuto',
    'invalid-path': 'il percorso non è valido',
    'no-project': 'nessun progetto aperto',
    'opening-cancelled': "nel frattempo è stata scelta un'altra cartella",
  },
  notation: {
    lang: 'it',
    children: (n) => `+ ${n} ${n === 1 ? 'figlio' : 'figli'}`,
    progress: (done, total) => `${done} di ${total} fatti`,
  },
};
