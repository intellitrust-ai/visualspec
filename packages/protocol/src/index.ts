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

/** Le lingue dell'interfaccia (Requisito 18). */
export type Language = 'it' | 'en';

/**
 * Gli accenti, la tavolozza chiusa da cui la descrizione del formato sceglie il colore di un tipo di elemento, di un tipo
 * di relazione o di un valore di attributo (ADR-012 D3). Il client ha i valori nei due temi (Requisito 19).
 */
export type Accent =
  | 'blue'
  | 'violet'
  | 'purple'
  | 'brown'
  | 'tan'
  | 'green'
  | 'teal'
  | 'orange'
  | 'olive'
  | 'amber'
  | 'gray'
  | 'red'
  | 'steel';

/**
 * Il tratto di un tipo di relazione, da un insieme chiuso (ADR-012 D3); senza, pieno. Le citazioni e i contenimenti
 * hanno il loro.
 */
export type Stroke = 'dashed' | 'short-dashed' | 'dash-dot';

/**
 * Il tono di uno stato (ADR-012 D3): ne decide il colore e se il nodo appare spento (`rejected`, `deprecated`,
 * `superseded`). Il nome dello stato è del formato.
 */
export type Tone =
  'proposed' | 'accepted' | 'in-progress' | 'done' | 'rejected' | 'deprecated' | 'superseded';

/** Il legame tra un elemento e il suo contenitore (ADR-012 D2). */
export type Bond = 'autonomous' | 'part';

/** Un tipo di elemento del formato (ADR-012 D3). */
export interface TypeDescription {
  id: string;
  label: string;
  /** Il nome al plurale, per il numero delle parti di un contenitore e per i filtri. */
  plural: string;
  /** I tipi che un elemento di questo tipo può contenere, con il loro legame. */
  contains?: { type: string; bond: Bond }[];
  /**
   * I tipi degli elementi esterni che, nelle viste in cui un elemento di questo tipo è interno, si mostrano sul loro
   * contenitore (ADR-012 D5): nelle viste in cui una change è interna, i requisiti che tocca sono sulla capability.
   */
  gathers?: string[];
  accent: Accent;
}

/** Un tipo di relazione tipizzata del formato. */
export interface RelationTypeDescription {
  id: string;
  label: string;
  accent: Accent;
  stroke?: Stroke;
}

/** Un valore di stato del formato. */
export interface StatusDescription {
  id: string;
  label: string;
  tone: Tone;
}

/** Un attributo che il formato riconosce, con i suoi valori (la priorità di un requisito architecture-centric). */
export interface AttributeDescription {
  id: string;
  label: string;
  /** I tipi di elemento che lo hanno. */
  types: string[];
  /** Si può filtrare per i suoi valori (Requisito 11). */
  filter: boolean;
  /** Il nodo lo mostra, come etichetta colorata (Requisito 3.1). */
  node: boolean;
  values: {
    id: string;
    label: string;
    /** Come si mostra nel nodo, se diverso da `label` (`priorità alta`). */
    short?: string;
    accent?: Accent;
  }[];
}

/**
 * La descrizione del formato (ADR-012 D3), nella lingua chiesta: tutto ciò che il client sa di un formato. Gli elementi,
 * le relazioni e gli avvisi portano identificatori che la descrizione spiega.
 */
export interface FormatDescription {
  /** Il nome del formato, uguale in ogni lingua. */
  name: string;
  types: TypeDescription[];
  /** I tipi di relazione tipizzata che il formato riconosce, nell'ordine in cui si elencano. */
  relationTypes: RelationTypeDescription[];
  /** L'accento di un tipo di relazione che il formato non riconosce, con il nome scritto come etichetta. */
  otherRelation: { accent: Accent; stroke?: Stroke };
  statuses: StatusDescription[];
  attributes: AttributeDescription[];
  /**
   * I testi degli avvisi propri del formato, per tipo di avviso, con i parametri come `{nome}`; un testo può dipendere
   * dal valore di un parametro (`by`). Gli avvisi generici hanno il testo nel dizionario del client.
   */
  warnings: Record<string, WarningText>;
}

/** Il testo di un avviso del formato: uno solo, oppure uno per valore del parametro `by`. */
export type WarningText = string | { by: string; texts: Record<string, string> };

/** Avanzamento di un cambiamento: compiti completati su quelli previsti, mostrato come `n/m` (ADR-012 D2). */
export interface Progress {
  done: number;
  total: number;
}

/** La specie di una relazione (ADR-012 D2). */
export type RelationKindName = 'containment' | 'citation' | 'typed';

/**
 * Identificatore di una vista: `requirements`, `Req-N` (un file di requisito), `ADR-NNN`, `decisions`, `PLAN-N`,
 * `plans`, `all` (model.md, sezione 5).
 */
export type ViewId = string;

/**
 * Un nodo di una vista: i dati da disegnare (Requisito 3.1). Tipo, stato e valori degli attributi sono identificatori
 * della descrizione del formato.
 */
export interface ViewNode {
  /** Identificatore dell'elemento: è anche la chiave del nodo nel layout. */
  id: string;
  type: string;
  /** L'elemento è una parte del suo contenitore (ADR-012 D2): un nodo più piccolo. */
  part?: boolean;
  /** Ciò che il nodo mostra in testa per riconoscere e citare l'elemento (Requisito 3.1). */
  header: string;
  title: string;
  /** Inizio del testo, per le parti senza titolo. */
  summary?: string;
  /** Lo stato effettivo, con le regole del formato già applicate (un ADR superato è superato). */
  status?: string;
  /** I valori riconosciuti degli attributi della descrizione, per attributo. */
  values?: Record<string, string>;
  /** Avanzamento, per un cambiamento il cui formato lo prevede. */
  progress?: Progress;
  /** Per un contenitore di parti: il numero delle sue parti, anche zero. */
  parts?: number;
  /** Elemento di un altro documento (Requisito 4). */
  external: boolean;
  /** La vista del documento che contiene l'elemento: si apre selezionando il nodo esterno. */
  view: ViewId;
  /** Escluso da un filtro sugli elementi (tipo, stato, attributi): il client lo nasconde o lo attenua. */
  filteredOut?: boolean;
}

/** Un collegamento: una o più relazioni dello stesso tipo tra gli stessi due nodi, oppure un contenimento. */
export interface ViewLink {
  /** `origine>tipo>destinazione`, con gli identificatori dei due nodi: la chiave del collegamento nel layout. */
  key: string;
  from: string;
  to: string;
  kind: RelationKindName;
  /**
   * Tipo normalizzato, senza spazi: un tipo di relazione della descrizione, `citation`, `containment`, oppure il tipo di
   * un nome che il formato non riconosce (model.md, sezione 5).
   */
  type: string;
  /** Il nome scritto, per un tipo che il formato non riconosce: testo dell'autore (ADR-012 D3). */
  label?: string;
  /** Numero delle relazioni rappresentate. */
  count: number;
  /** Le intestazioni delle parti senza nodo nella vista, rappresentate dal nodo del contenitore (es. `D2`). */
  parts?: string[];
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

/** Opzioni e filtri di una vista (Requisiti 3 e 11; model.md, sezione 5), con gli identificatori del formato. */
export interface ViewOptions {
  /**
   * Vista d'insieme: i tipi di elemento che esclude. Per impostazione predefinita contiene gli elementi di tutti i tipi
   * che non sono parti; una parte segue il suo contenitore.
   */
  without?: string[];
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
   * Filtri sugli elementi (Requisito 11): i nodi che non li rispettano sono marcati con `filteredOut`. Una parte vale
   * come il suo contenitore per tipo e per stato.
   */
  types?: string[];
  /** Gli stati ammessi; `none` è "non indicato": elementi senza uno stato riconosciuto. */
  statuses?: string[];
  /**
   * I valori ammessi di ciascun attributo filtrabile (`{ priority: ['high', 'none'] }`); `none` è "non indicato". Un
   * attributo assente non filtra; vale solo per i tipi che lo hanno.
   */
  attributes?: Record<string, string[]>;
}

/** Un risultato della ricerca testuale (Requisito 11). */
export interface SearchResult {
  id: string;
  type: string;
  /** Il contenitore, per una parte (una decisione e il suo ADR): l'elenco dei file segna anche lui. */
  part?: string;
  /** Come si mostra: l'intestazione, preceduta da quella del contenitore per una decisione (`ADR-004/D2`). */
  header: string;
  title: string;
  /** Il documento che definisce l'elemento, se c'è. */
  path?: string;
  view: ViewId;
  /** Dove è stato trovato il testo cercato. */
  field: 'id' | 'title' | 'text';
  /** Il testo intorno a ciò che è stato trovato, per i risultati nel testo. */
  excerpt?: string;
}

// ---------- Avvisi e file (Requisiti 4 e 14)

// ---------- Formati di documentazione (Requisito 20; ADR-012)

/** Quanto un formato è certo che il progetto sia nel suo formato (ADR-012 D4). */
export type Certainty = 'certo' | 'possibile';

/** Identificatore di un formato (`architecture-centric`, `openspec`), quello di `visualspec.settings`. */
export type FormatId = string;

/** Un formato che l'applicazione sa leggere. */
export interface FormatInfo {
  id: FormatId;
  /** Il nome da mostrare, uguale nelle due lingue. */
  name: string;
}

/** Il formato del progetto aperto (Requisito 20.3; ADR-012 D4). */
export interface ProjectFormat {
  /** Il formato del progetto; assente se il progetto aspetta la scelta dell'utente (`choose`). */
  id?: FormatId;
  /**
   * Da dove viene: `impostazioni` (scelto dall'utente, in `visualspec.settings`), `riconoscimento` (l'unica
   * candidata, o il formato già in uso durante un aggiornamento), `predefinito` (nessuna candidata: il primo formato).
   */
  source?: 'impostazioni' | 'riconoscimento' | 'predefinito';
  /** Le candidate del riconoscimento: i formati certi, oppure, se non ce ne sono, quelli possibili. */
  candidates: FormatId[];
  /** I formati che l'applicazione sa leggere, nell'ordine in cui si propongono. */
  available: FormatInfo[];
  /**
   * Il riconoscimento è ambiguo e non c'è una scelta salvata: il progetto non è stato letto, e il client chiede
   * all'utente quale formato usare prima di mostrarlo.
   */
  choose: boolean;
  /**
   * I formati da proporre: con `choose`, le candidate; altrimenti, per il comando che cambia il formato, quello in uso
   * e ogni formato che riconosce qualcosa del progetto. Il primo è quello in uso, se c'è.
   */
  choices: FormatId[];
}

/**
 * Corpo di `PUT /api/format`: il formato scelto dall'utente, che il server salva in `visualspec.settings` e con cui
 * rilegge il progetto. Risponde con `ProjectInfo`.
 */
export interface FormatChoiceRequest {
  format: FormatId;
}

/**
 * Come un file compare nell'elenco (Requisito 4): un documento del formato, che contiene elementi o li riguarda, un
 * altro documento markdown, un diagramma.
 */
export type FileEntryKind = 'document' | 'markdown' | 'diagram';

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
  /**
   * Un file `visualspec.layout` o `visualspec.settings` in una cartella in cui non si cerca: non si legge, perché il
   * progetto usa quello nella sua cartella, `expected` come lo si vede dalla cartella aperta (ADR-001 D1).
   */
  'file-ignorato': { expected: string };
  /**
   * La cartella dei documenti che `visualspec.settings` indica (`folder`) non esiste o è fuori dal progetto: si è
   * aperta la cartella del progetto (ADR-012 D4).
   */
  'cartella-documenti-mancante': { folder: string };
  /**
   * La cartella aperta è quella dei documenti di un formato (`folder`, es. `spec`): layout e impostazioni stanno nella
   * cartella aperta, quindi conviene aprire la cartella del progetto che la contiene (ADR-001 D1).
   */
  'cartella-documenti-aperta': { folder: string };
  /**
   * `visualspec.settings` non vale: non è JSON nella forma attesa, oppure indica un formato (`format`) sconosciuto; il
   * formato si riconosce come se il file non lo indicasse (ADR-012 D4).
   */
  'impostazioni-non-valide': { format?: string };
  /**
   * Il riconoscimento trova formati (`candidates`) diversi da quello in uso (`format`), che resta: salvato nelle
   * impostazioni (`saved`) o in uso da prima. L'utente può scegliere di nuovo (Requisito 20.3).
   */
  'formato-diverso': { format: FormatId; saved: boolean; candidates: FormatId[] };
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

/** Un avviso generico, comune a tutti i formati: il suo testo è nel dizionario del client (Requisito 18). */
export type GenericWarning = {
  [K in WarningKind]: WarningBase & { kind: K; params: WarningParams[K]; format?: undefined };
}[WarningKind];

/**
 * Un avviso proprio del formato (ADR-012 D3): il suo testo è nella descrizione del formato, per tipo, con i parametri
 * come `{nome}`.
 */
export interface FormatWarning extends WarningBase {
  format: true;
  kind: string;
  params: Record<string, string | number>;
}

/** Un avviso della lettura o della risoluzione (Requisito 14): il tipo, i suoi parametri e dove si trova. */
export type Warning = GenericWarning | FormatWarning;

/** Un elemento come voce dell'elenco dei file: numero (nell'identificatore), titolo e stato (Requisito 4). */
export interface FileElement {
  id: string;
  type: string;
  header: string;
  title: string;
  status?: string;
  /** Vista grafica che si apre selezionando la voce. */
  view: ViewId;
  /** Riga da 1 in cui inizia l'elemento nel file: la vista documento parte da lì. */
  line: number;
}

/**
 * Una cartella dell'elenco (Requisito 4; ADR-012 D5) che ha una vista: la sua, se ha elementi, o quella dell'elemento
 * che è (una capability, una change).
 */
export interface FileFolder {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  /** La vista che si apre selezionando la cartella. */
  view: ViewId;
  /** L'elemento che la cartella è, con intestazione, titolo e stato. */
  element?: FileElement;
  /** Il documento da aprire per quell'elemento: quello che lo definisce, o il primo della cartella se non c'è. */
  document?: string;
}

/** Un file dell'elenco a sinistra (Requisito 4). */
export interface FileEntry {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  kind: FileEntryKind;
  /** Il tipo dell'elemento principale del file, se è un documento di elementi: ne decide l'icona. */
  type?: string;
  /** Titolo del documento: quello dell'elemento principale, oppure il titolo di livello 1. */
  title?: string;
  /** L'elemento del file (file di requisito, di ADR, di piano), se è stato letto. */
  element?: FileElement;
  /**
   * Gli elementi principali di un documento che ne definisce più di uno (gli ADR di `decisions.md`, i requisiti di
   * `requirements.md`), ciascuno selezionabile come un file.
   */
  entries?: FileElement[];
  /**
   * Vista grafica del file, se ne ha una; altrimenti il file ha solo la vista documento o l'editor dei diagrammi. Con
   * `document` è la vista del selettore Grafo / Documento.
   */
  view?: ViewId;
  /**
   * Il file si apre nella vista documento: non definisce elementi, oppure solo quello della cartella in cui sta (la
   * proposta di una change), il cui grafo si apre dalla cartella (ADR-012 D5).
   */
  document?: true;
  warnings: Warning[];
}

/** Risposta di `GET /api/files`. */
export interface FilesResponse {
  /** La cartella del formato, relativa al progetto (`''` è il progetto stesso): la radice dell'elenco (ADR-012 D4). */
  root: string;
  /** Le cartelle con una vista, nell'ordine dei percorsi (ADR-012 D5); la cartella del formato è la vista `all`. */
  folders: FileFolder[];
  files: FileEntry[];
  /** Avvisi che riguardano il progetto intero, non un file. */
  warnings: Warning[];
  /**
   * I tipi di relazione presenti nel progetto, citazioni escluse, per il filtro per tipo di relazione (Requisito 11):
   * prima i tipi noti nell'ordine di format-archcentric.md, sezione 6.3, poi gli altri. `type` e `label` come in `ViewLink`.
   */
  relationTypes: { type: string; label?: string }[];
  /** Numero delle voci orfane di `visualspec.layout`, che il comando dedicato elimina (ADR-001 D4). */
  layoutOrphans: number;
}

// ---------- Progetto e selettore delle cartelle (ADR-002 D2)

/** Risposta di `GET /api/project`, `POST /api/project` e `DELETE /api/project`. */
export interface ProjectInfo {
  /** Percorso assoluto della cartella del progetto aperto; `null` se nessun progetto è aperto. */
  folder: string | null;
  /** Nome del progetto, da mostrare: il nome della cartella aperta. */
  name?: string;
  /**
   * La cartella dei documenti relativa alla cartella del progetto, con `/`, quando le impostazioni ne indicano una
   * (es. `docs/specifiche`); assente altrimenti.
   */
  subfolder?: string;
  /** Cartella delle specifiche, relativa al progetto: `spec` oppure `''` (format-archcentric.md, sezione 1). */
  specRoot?: string;
  /** Il formato del progetto (Requisito 20.3). */
  format?: ProjectFormat;
  /**
   * La descrizione del formato del progetto, nella lingua chiesta con `?lang=` (ADR-012 D3); assente se il progetto
   * aspetta la scelta del formato.
   */
  description?: FormatDescription;
  /**
   * Non si sa dove sono i documenti: la cartella del progetto non ha `spec/` né `openspec/` e nessun formato riconosce
   * i suoi file. Il client chiede la cartella (`PUT /api/documents`) prima di mostrare il progetto (ADR-012 D4).
   */
  chooseDocuments?: boolean;
}

/** Corpo di `PUT /api/documents`: la cartella dei documenti, relativa al progetto; `.` è il progetto stesso. */
export interface DocumentsChoiceRequest {
  folder: string;
}

/** Risposta di `GET /api/project/folders?path=...`: le sottocartelle di una cartella del progetto, solo i nomi. */
export interface ProjectFolderListing {
  /** La cartella elencata, relativa al progetto, con `/`; `''` è il progetto. */
  path: string;
  /** Nomi delle sottocartelle non nascoste, senza le dipendenze, in ordine alfabetico. */
  folders: string[];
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
  /** Specie, tipo e nome scritto, come in `ViewLink`. */
  kind: RelationKindName;
  type: string;
  label?: string;
  /**
   * L'altro elemento della relazione: la destinazione per quelle in uscita, l'origine per quelle in ingresso. `header`
   * è come in `SearchResult`.
   */
  element: {
    id: string;
    type: string;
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
  type: string;
  header: string;
  title: string;
  summary?: string;
  status?: string;
  values?: Record<string, string>;
  progress?: Progress;
  date?: string;
  path: string;
  /** Riga da 1 in cui inizia l'elemento. */
  line: number;
  /** La vista grafica del documento che contiene l'elemento. */
  view: ViewId;
  /**
   * Il contenitore e gli elementi contenuti (ADR-012 D2): il contenitore, gli elementi autonomi che contiene
   * direttamente (`children`) e le sue parti (`parts`).
   */
  parent?: string;
  children?: string[];
  parts?: string[];
  /** Gli elementi nominati in `parent`, `children` e `parts`: come si mostrano e di che tipo sono. */
  related?: Record<string, { header: string; type: string }>;
  /** Sezioni dell'elemento, se il formato le prevede, nell'ordine del documento. */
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
 * - elenchi `without`, `relationTypes`, `hiddenRelationTypes`, `types`, `statuses` con i valori separati da virgole;
 *   un elenco vuoto (`types=`) non sceglie niente, un parametro assente non filtra;
 * - un elenco `attribute.<attributo>` per ogni attributo filtrato (`attribute.priority=high,none`).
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
