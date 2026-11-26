// Il modello (ADR-015 D3; model.md, sezioni 2-4): il contenuto di un documento e del progetto (elementi, attributi,
// riferimenti grezzi e avvisi), le relazioni e il progetto risolto.
// Convenzione sulle righe: `line` è da 1 (come la mostra un editor), `lineStart`/`lineEnd` sono da 0 con la fine
// esclusa (come la `map` di markdown-it).

import type {
  ElementRole,
  FileKind,
  FormatCategory,
  FormatId,
  FormatType,
  LocalizedText,
  Priority,
  Progress,
  RelationRole,
  Status,
  Warning,
} from '@visualspec/protocol';

export type { FileKind, Priority, Progress, Status };

/**
 * Un file del progetto e il tipo di documento con cui si legge: rivendicato da un formato (ADR-015 D4), oppure un
 * documento markdown qualsiasi, un diagramma o il file di layout. Un formato può aggiungere campi propri, come il
 * numero preso dal nome del file.
 */
export interface FileClaim {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  kind: FileKind;
  /** Il formato che lo rivendica; assente per un documento markdown qualsiasi, un diagramma o il layout. */
  format?: FormatId;
  /** Il ruolo degli elementi del file, se è un documento di elementi: ne decide l'icona (ADR-012 D2). */
  role?: ElementRole;
}

/**
 * Un riferimento come compare nel documento, non ancora risolto (model.md, sezione 4): un link, un identificatore nel
 * testo, oppure un legame dato dalla struttura dei documenti (`structure`), come una delta di OpenSpec.
 */
export interface RawReference {
  form: 'link' | 'text' | 'structure';
  /** Identificatore della destinazione, come lo dà il formato: `Req-1.2`, `ADR-001`, `ADR-001/D2`, `PLAN-1`. */
  target: string;
  /** L'elemento e tutti quelli che contiene, a qualunque profondità (`Req-N.*`, format-archcentric.md, sezione 6.3). */
  subtree: boolean;
  line: number;
  /**
   * Il file in cui è scritto, se non è quello dell'elemento: un legame che il formato ricava da un altro documento (la
   * delta di una change di OpenSpec è un riferimento della change, ADR-014 D5).
   */
  path?: string;
  /** La relazione, per un riferimento che non è in un attributo né una citazione (ADR-014 D5). */
  relation?: RelationKind;
  /**
   * Come si mostra la destinazione, quando l'identificatore è sintetico e non si mostra (ADR-015 D4): il nome di un
   * requisito di OpenSpec. Lo usano l'avviso e il dettaglio di un riferimento non risolto.
   */
  label?: string;
  /**
   * Un link a un file che il formato del documento non riconosce: `target` è il percorso del file, relativo al
   * progetto, con l'ancora dopo `#`. La risoluzione lo affida al formato che rivendica il file (ADR-012 D5).
   */
  byPath?: boolean;
}

export interface Attribute {
  /** Nome così come è scritto, senza i due punti. */
  name: string;
  /** Valore così come è scritto, con le righe di continuazione unite da uno spazio. */
  value: string;
  line: number;
  references: RawReference[];
}

export type { Warning, WarningKind } from '@visualspec/protocol';

/** Una sezione con nome di un elemento, come quelle di un ADR (format-archcentric.md, sezione 4.3). */
export interface Section {
  /** Il tipo della sezione nel suo formato (es. `contesto`, `decisioni`). */
  type: string;
  title: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

/**
 * Un elemento (model.md, sezione 3): ciò che diventa un nodo. Un formato può aggiungere campi propri, che la parte
 * generica non usa (ADR-015 D4).
 */
export interface Element {
  /** Identificatore, unico nel progetto: è anche la chiave del nodo nel layout. */
  id: string;
  /** Ruolo e tipo del formato (ADR-012 D2). */
  role: ElementRole;
  formatType: FormatType;
  /** Intestazione del nodo (Requisito 3.1). */
  header: string;
  /** Titolo in testo semplice, senza numero né separatore. */
  title: string;
  /** Inizio del testo, per gli elementi senza titolo (come una decisione scritta come testo libero). */
  summary?: string;
  path: string;
  line: number;
  lineStart: number;
  lineEnd: number;
  /** Testo markdown dell'elemento, senza il titolo (per un ADR comprende le sue decisioni). */
  text: string;
  attributes: Attribute[];
  /** Riferimenti scritti nel testo dell'elemento: citazioni (format-archcentric.md, sezione 6.2). */
  references: RawReference[];
  status?: Status;
  priority?: Priority;
  date?: string;
  /** Avanzamento di un cambiamento (ADR-012 D2). */
  progress?: Progress;
  /** Il contenitore: il padre di un requisito, il registro di una decisione. */
  parent?: string;
  /** Le sezioni dell'elemento, nell'ordine del documento, se il formato le prevede. */
  sections?: Section[];
  /** I testi che i cambiamenti in corso propongono per l'elemento (ADR-015 D4; un `MODIFIED` di OpenSpec). */
  proposals?: Proposal[];
}

/** Il testo che un cambiamento propone per un elemento: il cambiamento e le righe del file in cui è scritto. */
export interface Proposal {
  /** Il cambiamento che lo propone. */
  from: string;
  path: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

/** Il contenuto di un documento (ADR-006 D3): i suoi elementi e gli avvisi della sua lettura. */
export interface DocumentContent {
  path: string;
  kind: FileKind;
  /** Titolo del documento: il titolo di livello 1, o quello proprio del file (`requirements.md`, `decisions.md`). */
  title?: string;
  elements: Element[];
  warnings: Warning[];
}

/** Il contenuto del progetto: i documenti e i loro elementi, senza duplicati. */
export interface ProjectContent {
  /** Cartella delle specifiche, relativa al progetto: `spec` oppure `''` (format-archcentric.md, sezione 1). */
  specRoot: string;
  /**
   * I formati attivi, con le categorie che servono, nell'ordine delle categorie (ADR-012 D3), e le cartelle dei loro
   * documenti relative al progetto.
   */
  formats: { id: FormatId; categories: FormatCategory[]; root: string }[];
  files: FileClaim[];
  documents: DocumentContent[];
  /** Elementi del progetto senza duplicati: per ogni identificatore vale il primo trovato (Requisiti 21.3, 21.4, 21.7). */
  elements: Map<string, Element>;
  warnings: Warning[];
}

/** Tipo, nome da mostrare e ruolo di una relazione (ADR-012 D2). */
export interface RelationKind {
  /** Tipo normalizzato, senza spazi (model.md, sezione 5): `related`, `derives-from`, ..., `citation`. */
  type: string;
  /** Nome da mostrare: il nome del tipo per i tipi noti, il nome scritto per gli altri. */
  label: string;
  /** Il nome nelle due lingue, per i tipi che il formato nomina (ADR-015 D4). */
  names?: LocalizedText;
  role: RelationRole;
}

/** Le citazioni: riferimenti nel testo, o in attributi che non sono di relazione. */
export const CITATION_KIND: RelationKind = {
  type: 'citation',
  label: 'citation',
  role: 'citation',
};

/** I contenimenti: un elemento e il suo contenitore (`parent`). */
export const CONTAINMENT_KIND: RelationKind = {
  type: 'containment',
  label: 'containment',
  role: 'containment',
};

/** I ruoli delle relazioni tipizzate, nell'ordine in cui si elencano (format-archcentric.md, sezione 6.3). */
export const RELATION_ROLES: readonly RelationRole[] = [
  'related',
  'depends-on',
  'satisfies',
  'implements',
  'derives-from',
  'refines',
  'supersedes',
  'superseded-by',
  'modifies',
];

/**
 * I tipi di relazione che hanno un significato per l'applicazione: i ruoli, le citazioni, i contenimenti e le operazioni
 * delle delta di OpenSpec (ADR-014 D5). Il nome di un attributo che il formato non riconosce non deve produrne uno,
 * altrimenti la sua relazione si confonderebbe con quelle di quel tipo (nel filtro, nelle chiavi del layout).
 */
export const RESERVED_RELATION_TYPES: ReadonlySet<string> = new Set([
  ...RELATION_ROLES,
  'citation',
  'containment',
  'adds',
  'removes',
  'renames',
]);

/** Il punto di un documento da cui nasce una relazione (model.md, sezione 4). */
export interface RelationSource {
  path: string;
  line: number;
  form: RawReference['form'];
  /** Nome dell'attributo di relazione, così come è scritto; assente per le citazioni. */
  attribute?: string;
  /** Per le relazioni nate da `Req-N.*`: l'identificatore di `Req-N` (format-archcentric.md, sezione 6.3). */
  subtree?: string;
}

/**
 * Un legame orientato tra due elementi, ricavato da uno o più riferimenti risolti con la stessa origine, la stessa
 * destinazione e lo stesso tipo (model.md, sezione 4).
 */
export interface Relation extends RelationKind {
  from: string;
  to: string;
  sources: RelationSource[];
}

/** Un riferimento la cui destinazione non esiste (Requisito 9.3). */
export interface UnresolvedReference {
  /** Elemento che contiene il riferimento. */
  from: string;
  /** Destinazione scritta, normalizzata; `Req-N.*` per un sottoalbero. */
  target: string;
  path: string;
  line: number;
  attribute?: string;
}

/** Il progetto risolto: gli elementi letti, le relazioni tra loro e i riferimenti non risolti. */
export interface ResolvedProject {
  content: ProjectContent;
  elements: Map<string, Element>;
  relations: Relation[];
  /** Relazioni per elemento di origine e per elemento di destinazione. */
  outgoing: Map<string, Relation[]>;
  incoming: Map<string, Relation[]>;
  unresolved: UnresolvedReference[];
  /** Gli elementi contenuti direttamente in ciascun elemento (`parent`), in ordine di lettura. */
  children: Map<string, string[]>;
  /** Gli elementi superati, secondo le regole del formato (per un ADR: model.md, sezione 3). */
  superseded: Set<string>;
  /** Tutti gli avvisi: quelli della lettura e quelli della risoluzione. */
  warnings: Warning[];
}
