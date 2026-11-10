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

// ---------- Elementi e viste (model.md, sezioni 3 e 5; ADR-006 D2)

/** Stato riconosciuto di un requisito, di un ADR o di un piano (format.md, sezione 2.4). */
export type Status =
  'proposto' | 'accettato' | 'in corso' | 'implementato' | 'rifiutato' | 'deprecato' | 'superato';

/** Priorità riconosciuta di un requisito (format.md, sezione 3.3). */
export type Priority = 'alta' | 'media' | 'bassa';

export type ElementKind = 'requirement' | 'adr' | 'decision' | 'plan';

/**
 * Identificatore di una vista: `requirements`, `Req-N` (un file di requisito), `ADR-NNN`, `PLAN-N`, `all`
 * (model.md, sezione 5).
 */
export type ViewId = string;

/** Un nodo di una vista: i dati da disegnare (Requisito 3.1). */
export interface ViewNode {
  /** Identificatore dell'elemento: è anche la chiave del nodo nel layout. */
  id: string;
  kind: ElementKind;
  title: string;
  /** Inizio del testo, per le decisioni senza titolo. */
  summary?: string;
  status?: Status;
  priority?: Priority;
  /** Numero delle decisioni, per un ADR. */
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
  /** Tipo normalizzato, senza spazi: `correlato`, `deriva-da`, ..., `citazione`, `contenimento` (model.md, sezione 5). */
  type: string;
  /** Nome del tipo da mostrare: il nome italiano per i tipi noti, il nome dell'attributo per gli altri. */
  label: string;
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
}

/** Opzioni e filtri di una vista (Requisiti 3 e 11; model.md, sezione 5). */
export interface ViewOptions {
  /** Vista d'insieme: quali elementi contiene. Per impostazione predefinita tutti. */
  requirements?: boolean;
  adrs?: boolean;
  plans?: boolean;
  /** Mostra le citazioni (predefinito: no). */
  citations?: boolean;
  /** Mostra i nodi esterni (predefinito: sì). */
  external?: boolean;
  /** Mostra le relazioni in ingresso dai nodi esterni (predefinito: sì). */
  incoming?: boolean;
  /** Solo i collegamenti di questi tipi; i contenimenti restano sempre. */
  relationTypes?: string[];
  /**
   * Filtri sugli elementi (Requisito 11): i nodi che non li rispettano sono marcati con `filteredOut`. Una decisione
   * vale come il suo ADR per lo stato, e ADR e decisioni sono un tipo solo; la priorità riguarda solo i requisiti.
   */
  kinds?: FilterKind[];
  priorities?: PriorityFilter[];
  statuses?: StatusFilter[];
}

/**
 * I tipi di elemento del filtro (Requisito 11): `decision` comprende gli ADR e le loro decisioni, che nel filtro
 * sono un tipo solo.
 */
export type FilterKind = 'requirement' | 'decision' | 'plan';

/** Valori del filtro per priorità; `nessuna` è "non indicato": requisiti senza una priorità riconosciuta. */
export type PriorityFilter = Priority | 'nessuna';
/** Valori del filtro per stato; `nessuno` è "non indicato": elementi senza uno stato riconosciuto. */
export type StatusFilter = Status | 'nessuno';

/** Un risultato della ricerca testuale (Requisito 11). */
export interface SearchResult {
  id: string;
  kind: ElementKind;
  title: string;
  path: string;
  view: ViewId;
  /** Dove è stato trovato il testo cercato. */
  field: 'id' | 'title' | 'text';
  /** Il testo intorno a ciò che è stato trovato, per i risultati nel testo. */
  excerpt?: string;
}
