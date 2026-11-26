// Contratto tra server e client (ADR-006 D2). Questo modulo contiene solo tipi (ADR-010 D2).

/** Risposta di `GET /api/health`. */
export interface HealthResponse {
  name: 'visualspec';
  version: string;
}

/** Un blocco di diagramma di un documento, come lo riceve la vista documento (ADR-004 D5). */
export interface DiagramBlock {
  /** Numero d'ordine del blocco nel documento, da 0. */
  index: number;
  /** Testo Mermaid del blocco. */
  code: string;
}

/**
 * Un diagramma da modificare (ADR-004 D3): un file `.mermaid`, oppure il blocco `block` di un documento markdown.
 * Risposta di `GET /api/diagram?path=...[&block=N]`, e di `PUT /api/diagram` dopo la scrittura.
 */
export interface DiagramSource {
  /** Percorso del file, relativo alla cartella del progetto. */
  path: string;
  /** Numero d'ordine del blocco nel documento, da 0; assente per un file di diagramma. */
  block?: number;
  /** Il testo Mermaid, com'è ora sul disco. */
  text: string;
}

/**
 * Corpo di `PUT /api/diagram`: scrive un diagramma. Il server rilegge il file e scrive solo se il diagramma ha ancora il
 * testo `base`, quello che aveva quando è stato aperto o dopo l'ultima scrittura; il resto del documento resta
 * identico byte per byte (ADR-004 D3). Altrimenti risponde 409 con `DiagramConflict`.
 */
export interface DiagramWrite {
  path: string;
  block?: number;
  base: string;
  text: string;
}

/**
 * Perché un diagramma non è stato scritto (risposta 409 di `PUT /api/diagram`, nel campo `error`): il diagramma è
 * cambiato sul disco, il blocco non si ritrova più, o il testo nuovo chiuderebbe il blocco prima della sua fine.
 */
export type DiagramConflict = 'diagramma-cambiato' | 'diagramma-mancante' | 'diagramma-non-valido';

/**
 * Corpo di `POST /api/diagram`: crea un file di diagramma vuoto (Requisito 15). `path` è relativo alla cartella del
 * progetto, dentro la cartella delle specifiche, con estensione `.mermaid`; il file non deve esistere.
 */
export interface CreateDiagramRequest {
  path: string;
}

// ---------- Elementi e viste (model.md, sezioni 3 e 5; ADR-006 D2)

/** Stato riconosciuto di un requisito, di un ADR o di un piano (format-archcentric.md, sezione 2.4). */
export type Status =
  'proposto' | 'accettato' | 'in corso' | 'implementato' | 'rifiutato' | 'deprecato' | 'superato';

/** Priorità riconosciuta di un requisito (format-archcentric.md, sezione 3.3). */
export type Priority = 'alta' | 'media' | 'bassa';

/** Le lingue dell'interfaccia (Requisito 18). */
export type Language = 'it' | 'en';

/** Un testo in ogni lingua dell'interfaccia: il compilatore controlla che ci siano tutte. */
export type LocalizedText = Record<Language, string>;

/**
 * Ruolo di un elemento, da un insieme chiuso (ADR-012 D2): notazione, colori, filtri e icone dipendono da questo,
 * non dal formato.
 */
export type ElementRole = 'group' | 'requirement' | 'record' | 'decision' | 'change';

/** Tipo di un elemento nel suo formato, aperto: un identificatore e l'etichetta che l'adattatore dà nelle due lingue. */
export interface FormatType {
  id: string;
  label: LocalizedText;
}

/**
 * Ruolo di una relazione, da un insieme chiuso (ADR-012 D2): i tipi noti di format-archcentric.md, sezione 6.3, più il
 * contenimento, le citazioni e `modifies` (un cambiamento che modifica un elemento). Il colore dipende dal ruolo,
 * l'etichetta dal nome; una relazione con un nome non riconosciuto ha il ruolo `related` (ADR-013 D2).
 */
export type RelationRole =
  | 'related'
  | 'depends-on'
  | 'satisfies'
  | 'implements'
  | 'derives-from'
  | 'refines'
  | 'supersedes'
  | 'superseded-by'
  | 'containment'
  | 'citation'
  | 'modifies';

/** Avanzamento di un cambiamento: compiti completati su quelli previsti, mostrato come `n/m` (ADR-012 D2). */
export interface Progress {
  done: number;
  total: number;
}

/**
 * Identificatore di una vista: `requirements`, `Req-N` (un file di requisito), `ADR-NNN`, `decisions`, `PLAN-N`,
 * `plans`, `all` (model.md, sezione 5).
 */
export type ViewId = string;

/** Un nodo di una vista: i dati da disegnare (Requisito 3.1). */
export interface ViewNode {
  /** Identificatore dell'elemento: è anche la chiave del nodo nel layout. */
  id: string;
  role: ElementRole;
  formatType: FormatType;
  /** Ciò che il nodo mostra in testa per riconoscere e citare l'elemento (Requisito 3.1). */
  header: string;
  title: string;
  /** Inizio del testo, per le decisioni senza titolo. */
  summary?: string;
  status?: Status;
  priority?: Priority;
  /** Avanzamento, per un cambiamento il cui formato lo prevede. */
  progress?: Progress;
  /** Numero delle decisioni contenute: per un registro sempre, per un cambiamento se ne ha. */
  decisions?: number;
  /** ADR superato: per stato o per una relazione di sostituzione (model.md, sezione 3). */
  superseded?: boolean;
  /** Elemento di un altro documento (Requisito 4). */
  external: boolean;
  /** La vista del documento che contiene l'elemento: si apre selezionando il nodo esterno. */
  view: ViewId;
  /** Escluso da un filtro sugli elementi (tipo, priorità, stato): il client lo nasconde o lo attenua. */
  filteredOut?: boolean;
}

/** Un collegamento: una o più relazioni dello stesso tipo tra gli stessi due nodi, oppure un contenimento. */
export interface ViewLink {
  /** `origine>tipo>destinazione`, con gli identificatori dei due nodi: la chiave del collegamento nel layout. */
  key: string;
  from: string;
  to: string;
  /** Tipo normalizzato, senza spazi: `related`, `derives-from`, ..., `citation`, `containment` (model.md, sezione 5). */
  type: string;
  /** Nome del tipo da mostrare: il nome italiano per i tipi noti, il nome dell'attributo per gli altri. */
  label: string;
  /**
   * Il nome della relazione nelle due lingue, per i tipi che il formato nomina (le operazioni delle delta di OpenSpec,
   * ADR-014 D5): il client lo preferisce a `label`.
   */
  names?: LocalizedText;
  /** Ruolo della relazione: ne decide lo stile. */
  role: RelationRole;
  /** Numero delle relazioni rappresentate. */
  count: number;
  /** Decisioni di un ADR senza nodo nella vista, rappresentate dal nodo dell'ADR (es. `ADR-004/D2`). */
  decisions?: string[];
  /** Discendenti di `Req-N` raccolti sul suo nodo da un riferimento `Req-N.*` (Requisito 4). */
  descendants?: number;
}

export interface View {
  id: ViewId;
  nodes: ViewNode[];
  links: ViewLink[];
  /**
   * Il layout salvato della vista (ADR-001). Assente se la vista è automatica: il client la dispone con ELK e non
   * salva nulla finché l'utente non la modifica (ADR-007 D2).
   */
  layout?: ViewLayout;
  /**
   * La direzione del layout automatico scelta dall'utente (ADR-007 D2). Assente se vale quella predefinita della
   * vista, che decide il client.
   */
  direction?: LayoutDirection;
  /** L'inquadratura con cui l'utente ha lasciato la vista (Requisito 5); assente se non l'ha mai spostata. */
  frame?: ViewFrame;
}

// ---------- Layout (ADR-001; model.md, sezione 6)

/** Posizione dell'angolo in alto a sinistra di un nodo. */
export interface NodePosition {
  x: number;
  y: number;
}

/** Percorso di un collegamento: segmenti diritti tra gli snodi, oppure orizzontali e verticali (ADR-001 D2). */
export type LinkRoute = 'straight' | 'orthogonal';

/** Direzione del layout automatico: dall'alto in basso, da sinistra a destra, dal basso verso l'alto (ADR-007 D1). */
export type LayoutDirection = 'down' | 'right' | 'up';

/**
 * L'inquadratura di una vista (ADR-001 D2): lo zoom e il punto del diagramma nell'angolo in alto a sinistra della tela.
 * Se la tela si restringe, ad esempio aprendo il pannello di dettaglio a destra, la parte in alto a sinistra resta.
 */
export interface ViewFrame {
  zoom: number;
  origin: [number, number];
}

/** Lato di un nodo su cui si ancora un collegamento. */
export type AnchorSide = 'left' | 'right' | 'top' | 'bottom';

/** La forma salvata di un collegamento (ADR-001 D2). */
export interface LinkShape {
  /** Senza percorso vale `straight`. */
  route?: LinkRoute;
  /** Snodi, come coppie `[x, y]`. */
  points?: [number, number][];
  /**
   * Ancoraggi su origine e destinazione: il lato (`right`, il centro del lato) oppure il lato seguito dalla posizione
   * lungo il lato tra 0 e 1, da sinistra o dall'alto (`right 0.35`). Senza ancoraggio il collegamento parte dal bordo.
   */
  from?: string;
  to?: string;
}

/** Il layout di una vista: posizione dei nodi per identificatore, forma dei collegamenti per chiave. */
export interface ViewLayout {
  nodes: Record<string, NodePosition>;
  links: Record<string, LinkShape>;
}

/**
 * Corpo di `PUT /api/layout`: salva il layout di una vista. Con `replace` sostituisce tutte le voci della vista, come
 * quando una vista automatica viene fissata (ADR-007 D2); altrimenti aggiunge o aggiorna solo le voci indicate.
 */
export interface LayoutRequest {
  view: ViewId;
  replace?: boolean;
  nodes?: Record<string, NodePosition>;
  links?: Record<string, LinkShape>;
  /** L'inquadratura della vista; salvarla non fissa la vista. */
  frame?: ViewFrame;
}

/**
 * Risposta di `PUT /api/layout` e di `DELETE /api/layout?view=...[&direction=...]` (ritorno al layout automatico,
 * nella direzione indicata o in quella predefinita): il layout salvato della vista, `null` se la vista è automatica,
 * la direzione scelta, `null` se vale quella predefinita, e l'inquadratura salvata, `null` se non c'è. Il ritorno al
 * layout automatico toglie anche l'inquadratura.
 */
export interface LayoutResponse {
  view: ViewId;
  layout: ViewLayout | null;
  direction: LayoutDirection | null;
  frame: ViewFrame | null;
}

/** Risposta di `POST /api/layout/orphans`: elimina le voci orfane di tutte le viste (ADR-001 D4). */
export interface OrphansResponse {
  removed: number;
}

/** Opzioni e filtri di una vista (Requisiti 3 e 11; model.md, sezione 5). */
export interface ViewOptions {
  /**
   * Vista d'insieme: i ruoli che esclude (ADR-015 D4). Per impostazione predefinita contiene gli elementi di tutti i
   * ruoli; una decisione segue il suo contenitore.
   */
  without?: ElementRole[];
  /** Mostra le citazioni (predefinito: no). */
  citations?: boolean;
  /** Mostra i nodi esterni (predefinito: sì). */
  external?: boolean;
  /** Mostra le relazioni in ingresso dai nodi esterni (predefinito: sì). */
  incoming?: boolean;
  /** Solo i collegamenti di questi tipi; i contenimenti restano sempre. */
  relationTypes?: string[];
  /** Nasconde i collegamenti di questi tipi (filtro del client: un tipo che non conosce resta visibile). */
  hiddenRelationTypes?: string[];
  /**
   * Filtri sugli elementi (Requisito 11): i nodi che non li rispettano sono marcati con `filteredOut`. `kinds` sono
   * ruoli; una decisione vale come il suo registro per lo stato; la priorità riguarda solo i requisiti.
   */
  kinds?: FilterKind[];
  priorities?: PriorityFilter[];
  statuses?: StatusFilter[];
}

/**
 * I tipi di elemento del filtro (Requisito 11), per ruolo. Il client propone `record` e `decision` come una voce
 * sola.
 */
export type FilterKind = ElementRole;

/** Valori del filtro per priorità; `nessuna` è "non indicato": requisiti senza una priorità riconosciuta. */
export type PriorityFilter = Priority | 'nessuna';
/** Valori del filtro per stato; `nessuno` è "non indicato": elementi senza uno stato riconosciuto. */
export type StatusFilter = Status | 'nessuno';

/** Un risultato della ricerca testuale (Requisito 11). */
export interface SearchResult {
  id: string;
  role: ElementRole;
  /** Come si mostra: l'intestazione, preceduta da quella del contenitore per una decisione (`ADR-004/D2`). */
  header: string;
  title: string;
  path: string;
  view: ViewId;
  /** Dove è stato trovato il testo cercato. */
  field: 'id' | 'title' | 'text';
  /** Il testo intorno a ciò che è stato trovato, per i risultati nel testo. */
  excerpt?: string;
}

// ---------- Avvisi e file (Requisiti 4 e 14)

// ---------- Formati di documentazione (Requisito 20; ADR-012)

/** Le categorie dei documenti, ciascuna servita da al più un formato (ADR-012 D3). Non si mostrano all'utente. */
export type FormatCategory = 'specifications' | 'architecture-decisions';

/** Quanto un formato è certo che il progetto contenga documenti suoi, per una categoria (ADR-012 D4). */
export type Certainty = 'certo' | 'possibile';

/** Identificatore di un formato (`architecture-centric`, `openspec`), quello di `visualspec.settings`. */
export type FormatId = string;

/** Un formato che l'applicazione sa leggere. */
export interface FormatInfo {
  id: FormatId;
  /** Il nome da mostrare, uguale nelle due lingue. */
  name: string;
  categories: FormatCategory[];
}

/** Il formato di una categoria del progetto aperto (ADR-012 D4). */
export interface CategoryFormat {
  /** Il formato attivo; assente se la categoria è vuota o aspetta la scelta dell'utente. */
  format?: FormatId;
  /**
   * Da dove viene: `impostazioni` (scelto dall'utente, in `visualspec.settings`), `riconoscimento` (l'unica
   * candidata, o il formato già in uso durante un aggiornamento), `predefinito` (nessuna candidata: lo serve il formato
   * dell'altra categoria o, se nessuna categoria ne ha, il primo formato; ADR-012 D4).
   */
  source?: 'impostazioni' | 'riconoscimento' | 'predefinito';
  /** Le candidate del riconoscimento: i formati certi, oppure, se non ce ne sono, quelli possibili. */
  candidates: FormatId[];
}

/** Una combinazione di formati, al più uno per categoria: quella attiva, una da proporre o la scelta dell'utente. */
export type FormatChoice = Partial<Record<FormatCategory, FormatId>>;

/** I formati del progetto aperto (Requisito 20.3). */
export interface ProjectFormats {
  /** I formati che l'applicazione sa leggere, nell'ordine in cui si propongono. */
  available: FormatInfo[];
  categories: Record<FormatCategory, CategoryFormat>;
  /**
   * Il riconoscimento è ambiguo e non c'è una scelta salvata: il progetto non è stato letto, e il client chiede
   * all'utente quale combinazione usare prima di mostrarlo.
   */
  choose: boolean;
  /**
   * Le combinazioni da proporre: con `choose`, una candidata per categoria; altrimenti, per il comando che cambia i
   * formati, ogni formato che riconosce qualcosa del progetto. La prima è quella attiva, se c'è.
   */
  choices: FormatChoice[];
}

/**
 * Corpo di `PUT /api/formats`: la combinazione di formati scelta dall'utente, che il server salva in
 * `visualspec.settings` e con cui rilegge il progetto. Risponde con `ProjectInfo`.
 */
export interface FormatChoiceRequest {
  formats: FormatChoice;
}

/** Come un file è stato riconosciuto (format-archcentric.md, sezione 1). */
export type FileKind =
  | 'requirements' // requirements.md
  | 'requirement-file' // requirements/REQ-N-*.md
  | 'decisions' // decisions.md
  | 'adr-file' // decisions/ (o design/, adr/), un ADR per file
  | 'plan-file' // plans/PLAN-N-*.md (o implementation/, tasks/)
  | 'document' // documento di un altro formato, che ne conosce il tipo (es. la spec di una capability OpenSpec)
  | 'markdown' // altro documento markdown
  | 'diagram' // *.mermaid
  | 'layout'; // visualspec.layout

/** Il primo elemento con lo stesso identificatore: è quello che vale. */
export interface FirstDefinition {
  path: string;
  line: number;
}

/**
 * I parametri di ciascun tipo di avviso (Requisito 14). Il server descrive l'avviso con il tipo e i parametri, e il
 * client ne compone il testo nella lingua dell'interfaccia (Requisito 18).
 */
export interface WarningParams {
  /** Un titolo che non è quello di un requisito o di un ADR con il suo numero: la sezione è ignorata. */
  'titolo-non-riconosciuto': { heading: string; expected: 'requirement' | 'adr' };
  /** Il file di un requisito, di un ADR o di un piano senza titolo di livello 1. */
  'titolo-mancante': { id: string };
  /** Il numero del titolo (`title`) è diverso da quello del nome del file (`file`), che vale. */
  'numero-diverso': { title: string; file: string };
  /** Un secondo titolo di livello 1, trattato come titolo di livello 2. */
  'titolo-livello-1-in-piu': { heading: string };
  /** Un requisito che non discende da quello che dà il nome al file (`file`). */
  'figlio-fuori-dal-file': { id: string; file: string };
  /** Il valore di uno stato o di una priorità non è tra quelli riconosciuti. */
  'valore-non-riconosciuto': { attribute: 'status' | 'priority'; value: string };
  /**
   * Un elemento definito due volte; senza `first`, due volte nello stesso file, e vale il primo. `id` è
   * l'intestazione dell'elemento, se il formato non ha identificatori da mostrare (il nome di un requisito di OpenSpec).
   */
  'requisito-duplicato': { id: string; first?: FirstDefinition };
  'adr-duplicato': { id: string; first?: FirstDefinition };
  'piano-duplicato': { id: string; first?: FirstDefinition };
  'decisione-duplicata': { id: string };
  /** Un elenco numerato che non riprende la numerazione delle decisioni dopo `D{after}`. */
  'elenco-non-continuo': { after: number };
  'requisiti-mancanti': Record<string, never>;
  'adr-mancanti': Record<string, never>;
  /**
   * Un riferimento a un elemento che non esiste (Requisito 9.3): `target` è la destinazione come si mostra,
   * l'identificatore oppure, in un formato senza identificatori, il nome scritto.
   */
  'riferimento-non-risolto': { target: string };
  'codifica-non-valida': Record<string, never>;
  /** Il file non si può leggere: `reason` è il codice dell'errore del sistema (es. `EACCES`) o il suo messaggio. */
  'file-non-leggibile': { reason: string };
  'errore-interno': { reason: string };
  /** Una riga di `visualspec.layout` che non si interpreta: resta nel file (ADR-001 D4). */
  'layout-riga-non-valida': Record<string, never>;
  /** Una seconda riga per lo stesso nodo o collegamento di una vista: vale la prima (ADR-001 D2). */
  'layout-voce-duplicata': { view: ViewId; key: string };
  /**
   * La cartella non si può osservare: l'applicazione continua senza aggiornamento automatico (ADR-008 D1). `reason` è
   * il codice dell'errore del sistema (es. `EMFILE`) o il suo messaggio.
   */
  'osservazione-non-riuscita': { reason: string };
  /** Un elemento con lo stesso identificatore in due formati (ADR-012 D3): vale il primo. */
  'elemento-duplicato': { id: string; first: FirstDefinition };
  /** Un file rivendicato da due formati attivi (ADR-012 D3): vale `first`. */
  'file-di-due-formati': { first: FormatId; second: FormatId };
  /**
   * `visualspec.settings` non vale: non è JSON nella forma attesa, oppure indica un formato (`format`) sconosciuto o
   * che non serve quella categoria; la categoria si riconosce come se il file non lo indicasse (ADR-012 D4).
   */
  'impostazioni-non-valide': { format?: string };
  /**
   * Il riconoscimento trova formati (`candidates`) diversi da quello in uso (`format`), che resta: salvato nelle
   * impostazioni (`saved`) o attivo da prima. Senza `format` la categoria è vuota e ha più candidate. L'utente può
   * scegliere di nuovo (Requisito 20.3).
   */
  'formato-diverso': { format?: FormatId; saved: boolean; candidates: FormatId[] };
  /**
   * Un cambiamento di OpenSpec (`name`) presente due volte, in corso e in archivio o in due archivi: vale `first`, in
   * corso prima che in archivio (Requisito 22.6).
   */
  'cambiamento-duplicato': { name: string; first: FirstDefinition };
  /** Una rinomina di una delta di OpenSpec senza `FROM` o senza `TO` (`missing`): `name` è il nome scritto. */
  'rinomina-incompleta': { missing: 'from' | 'to'; name: string };
  /** Un requisito di una delta di OpenSpec fuori dalle sezioni delle operazioni (`## ADDED Requirements`, ...). */
  'requisito-fuori-da-operazione': { name: string };
  /** Uno scenario di OpenSpec con un titolo di livello `level` invece di 4, che OpenSpec non riconoscerebbe. */
  'scenario-livello-errato': { name: string; level: number };
}

export type WarningKind = keyof WarningParams;

interface WarningBase {
  /** Percorso del file, relativo alla cartella del progetto; vuoto per gli avvisi sul progetto intero. */
  path: string;
  /** Riga, da 1. */
  line?: number;
  /** Identificatore dell'elemento coinvolto, se c'è. */
  element?: string;
}

/** Un avviso della lettura o della risoluzione (Requisito 14): il tipo, i suoi parametri e dove si trova. */
export type Warning = {
  [K in WarningKind]: WarningBase & { kind: K; params: WarningParams[K] };
}[WarningKind];

/** Un elemento come voce dell'elenco dei file: numero (nell'identificatore), titolo e stato (Requisito 4). */
export interface FileElement {
  id: string;
  header: string;
  title: string;
  status?: Status;
  /** Vista grafica che si apre selezionando la voce. */
  view: ViewId;
  /** Riga da 1 in cui inizia l'elemento nel file: la vista documento parte da lì. */
  line: number;
}

/** Una vista di raccolta (Requisito 4): il nome che le dà il suo formato e i ruoli dei suoi elementi. */
export interface FileCollection {
  label: LocalizedText;
  /** I ruoli dei suoi elementi: il primo ne dà l'icona; tutti, tranne `decision`, sono un'opzione della vista d'insieme. */
  roles: ElementRole[];
}

/** Un file dell'elenco a sinistra (Requisito 4). */
export interface FileEntry {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  kind: FileKind;
  /** Ruolo degli elementi del file, se è un documento di elementi: ne decide l'icona. */
  role?: ElementRole;
  /** Titolo del documento: quello dell'elemento principale, oppure il titolo di livello 1. */
  title?: string;
  /** L'elemento del file (file di requisito, di ADR, di piano), se è stato letto. */
  element?: FileElement;
  /** Gli ADR di `decisions.md`, ciascuno selezionabile come un file di ADR. */
  adrs?: FileElement[];
  /** Vista grafica del file, se ne ha una; altrimenti il file ha solo la vista documento o l'editor dei diagrammi. */
  view?: ViewId;
  warnings: Warning[];
}

/** Risposta di `GET /api/files`. */
export interface FilesResponse {
  /**
   * Le viste in cima all'elenco, in quest'ordine: `all`, poi le viste di raccolta dei formati attivi che hanno
   * elementi (per il formato architecture-centric `requirements`, `decisions` e `plans`; Requisito 4).
   */
  views: ViewId[];
  /** Le viste di raccolta in `views`, tranne `all`. */
  collections: Partial<Record<ViewId, FileCollection>>;
  /**
   * Le cartelle dei formati attivi e la cartella delle specifiche, relative al progetto (`''` è il progetto stesso):
   * l'elenco ha una radice per ciascuna, se sono più di una (ADR-012 D3).
   */
  roots: string[];
  files: FileEntry[];
  /** Avvisi che riguardano il progetto intero, non un file. */
  warnings: Warning[];
  /**
   * I tipi di relazione presenti nel progetto, citazioni escluse, per il filtro per tipo di relazione (Requisito 11):
   * prima i tipi noti nell'ordine di format-archcentric.md, sezione 6.3, poi gli altri. `type` e `label` come in `ViewLink`.
   */
  relationTypes: { type: string; label: string; names?: LocalizedText; role: RelationRole }[];
  /** Numero delle voci orfane di `visualspec.layout`, che il comando dedicato elimina (ADR-001 D4). */
  layoutOrphans: number;
}

// ---------- Progetto e selettore delle cartelle (ADR-002 D2)

/** Risposta di `GET /api/project`, `POST /api/project` e `DELETE /api/project`. */
export interface ProjectInfo {
  /** Percorso assoluto della cartella del progetto aperto; `null` se nessun progetto è aperto. */
  folder: string | null;
  /** Nome del progetto, da mostrare: la cartella del repository git che contiene `folder`, altrimenti `folder`. */
  name?: string;
  /** `folder` relativa al repository (es. `spec`), con `/`; assente se coincidono o se non c'è un repository. */
  subfolder?: string;
  /** Cartella delle specifiche, relativa al progetto: `spec` oppure `''` (format-archcentric.md, sezione 1). */
  specRoot?: string;
  /** I formati del progetto (Requisito 20.3). */
  formats?: ProjectFormats;
}

/** Corpo di `POST /api/project`: apre il progetto nella cartella indicata (Requisito 7). */
export interface OpenProjectRequest {
  folder: string;
}

/** Risposta di `GET /api/folders?path=...`: le sottocartelle di una cartella, solo i nomi (ADR-002 D3). */
export interface FolderListing {
  /** Percorso assoluto della cartella elencata. */
  path: string;
  /** Cartella che la contiene; `null` per la radice. */
  parent: string | null;
  /** Nomi delle sottocartelle non nascoste, in ordine alfabetico. */
  folders: string[];
  /** La cartella ha una sottocartella `spec/`: probabilmente è un progetto. */
  hasSpec: boolean;
}

/** Risposta di un errore delle API: lo stato HTTP indica il tipo, il messaggio è da mostrare. */
export interface ErrorResponse {
  error: string;
}

// ---------- Documenti e dettaglio (ADR-006 D2; Requisiti 4.3 e 10)

/**
 * Risposta di `GET /api/document?path=...`: il documento in HTML per la vista documento (Requisito 4.3).
 *
 * Nell'HTML:
 * - un riferimento (link o identificatore nel testo) è `<a class="vs-ref" data-ref="ID">`, con la classe
 *   `vs-unresolved` se l'elemento non esiste;
 * - un link a un altro file del progetto è `<a data-path="spec/...">`, e un link esterno si apre in un'altra scheda;
 * - il titolo o la voce che apre un elemento ha `data-element="ID"`: la vista documento ci passa dalla vista grafica;
 * - ogni blocco di diagramma è `<div class="vs-diagram" data-diagram="N">`, con dentro il testo Mermaid in un
 *   `<pre>` finché il diagramma non viene disegnato al suo posto;
 * - i blocchi di primo livello hanno `data-line` (la riga, da 1); un blocco HTML scritto nel documento (ADR-006 D6),
 *   che non può ricevere attributi, è preceduto da un segnaposto vuoto `<span class="vs-line" data-line="N">`;
 * - un paragrafo che contiene un tag HTML di blocco (`<details>`, `<table>`, ...) è un `<div class="vs-paragraph">`.
 */
export interface DocumentResponse {
  path: string;
  html: string;
  diagrams: DiagramBlock[];
}

/** Una relazione nel pannello di dettaglio: l'altro elemento, il tipo e dove è scritta (Requisito 10). */
export interface DetailRelation {
  /** Tipo normalizzato (`related`, ..., `citation`) e nome da mostrare, come in `ViewLink`. */
  type: string;
  label: string;
  names?: LocalizedText;
  role: RelationRole;
  /**
   * L'altro elemento della relazione: la destinazione per quelle in uscita, l'origine per quelle in ingresso. `header`
   * è come in `SearchResult`.
   */
  element: {
    id: string;
    role: ElementRole;
    header: string;
    title: string;
    view: ViewId;
  };
  /** I punti dei documenti in cui la relazione è scritta. */
  sources: { path: string; line: number; attribute?: string }[];
  /** La relazione nasce da `Req-N.*`: l'identificatore di `Req-N` (format-archcentric.md, sezione 6.3). */
  subtree?: string;
}

/** Un attributo nel pannello di dettaglio. */
export interface DetailAttribute {
  name: string;
  /** Valore così come è scritto. */
  value: string;
  /** Valore in HTML, con i riferimenti marcati come nei documenti. */
  html: string;
}

/** Risposta di `GET /api/element?id=...`: il dettaglio di un elemento (Requisito 10). */
export interface ElementDetail {
  id: string;
  role: ElementRole;
  formatType: FormatType;
  /** Il formato dell'elemento (ADR-012 D2). */
  format: FormatInfo;
  header: string;
  title: string;
  summary?: string;
  status?: Status;
  priority?: Priority;
  progress?: Progress;
  date?: string;
  superseded?: boolean;
  path: string;
  /** Riga da 1 in cui inizia l'elemento. */
  line: number;
  /** La vista grafica del documento che contiene l'elemento. */
  view: ViewId;
  /**
   * Il contenitore e gli elementi contenuti: requisito padre (o la capability di un requisito di OpenSpec), figli
   * diretti, registro o cambiamento di una decisione (`adr`), decisioni di un registro o di un cambiamento.
   */
  parent?: string;
  children?: string[];
  adr?: string;
  decisions?: string[];
  /** Gli elementi nominati in `parent`, `children`, `adr` e `decisions`: come si mostrano e di che tipo sono. */
  related?: Record<string, { header: string; role: ElementRole; formatType: FormatType }>;
  /** Sezioni di un ADR, nell'ordine del documento. */
  sections?: { type: string; title: string; line: number }[];
  attributes: DetailAttribute[];
  /** Testo dell'elemento in HTML, senza il titolo e senza gli attributi; come `DocumentResponse.html`. */
  html: string;
  diagrams: DiagramBlock[];
  /** Relazioni in uscita e in ingresso, citazioni comprese (Requisito 11). */
  outgoing: DetailRelation[];
  incoming: DetailRelation[];
  /**
   * Riferimenti scritti nell'elemento verso elementi che non esistono (Requisito 9.3): `target` è la destinazione da
   * mostrare, come è scritta.
   */
  unresolved: { target: string; path: string; line: number; attribute?: string }[];
  /**
   * I testi che i cambiamenti in corso propongono per l'elemento (Requisito 22.2: un `MODIFIED` di OpenSpec), da
   * mostrare accanto al testo corrente.
   */
  proposed?: ProposedText[];
  warnings: Warning[];
}

/** Il testo che un cambiamento propone per un elemento, in HTML come `ElementDetail.html`, e dove è scritto. */
export interface ProposedText {
  change: { id: string; header: string; title: string; view: ViewId };
  path: string;
  /** Riga da 1 in cui inizia il testo proposto. */
  line: number;
  html: string;
  diagrams: DiagramBlock[];
}

/** Risposta di `GET /api/search?q=...` (Requisito 11). */
export interface SearchResponse {
  query: string;
  results: SearchResult[];
}

/**
 * `GET /api/view?id=...` restituisce una `View`. Le opzioni (`ViewOptions`) sono parametri dell'indirizzo:
 * - booleani `citations`, `external`, `incoming` con valore `1` o `0`;
 * - elenchi `without`, `relationTypes`, `hiddenRelationTypes`, `kinds`, `priorities`, `statuses` con i valori separati
 *   da virgole; un elenco vuoto
 *   (`kinds=`) non sceglie niente, un parametro assente non filtra.
 */
export type ViewResponse = View;

// ---------- Aggiornamento automatico (ADR-008)

/**
 * L'intestazione `x-visualspec-tab` con cui una scheda indica le richieste che fa: le notifiche dei cambiamenti che ha
 * causato portano il suo identificativo, e lei le ignora (ADR-008 D3).
 */
export type TabHeader = 'x-visualspec-tab';

/** Indirizzo del WebSocket delle notifiche (ADR-008 D3), con gli stessi controlli di Host, Origin e token delle API. */
export type EventsPath = '/api/events';

/**
 * Una notifica del server sul WebSocket (ADR-008 D3). Dice solo cosa è cambiato: i dati si richiedono poi con HTTP.
 * `revision` cresce a ogni cambiamento; `source` è la scheda che l'ha causato, se è stata una scheda.
 */
export type ServerEvent =
  /** Alla connessione: la revisione attuale, da confrontare con l'ultima nota dopo una riconnessione. */
  | { type: 'benvenuto'; revision: number }
  /** È stato aperto o chiuso un progetto. */
  | { type: 'apertura'; revision: number; source?: string }
  /** Sono cambiati documenti del progetto aperto: i percorsi dei file toccati, relativi al progetto. */
  | { type: 'progetto'; revision: number; paths: string[]; source?: string }
  /** È cambiato il layout di alcune viste; `views` è `null` se può essere cambiata ogni vista (es. il file da fuori). */
  | { type: 'layout'; revision: number; views: ViewId[] | null; source?: string }
  /**
   * È cambiato un file di diagramma (`.mermaid`). Un blocco di diagramma cambia con il suo documento: lo dice il
   * messaggio `progetto`.
   */
  | { type: 'diagramma'; revision: number; path: string; source?: string };
