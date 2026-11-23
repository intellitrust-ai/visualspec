// Il modello (ADR-015 D3; model.md, sezioni 2-4): il contenuto di un documento e del progetto (elementi, attributi,
// riferimenti grezzi e avvisi), le relazioni e il progetto risolto.
// Convenzione sulle righe: `line` è da 1 (come la mostra un editor), `lineStart`/`lineEnd` sono da 0 con la fine
// esclusa (come la `map` di markdown-it).

import type {
  ElementRole,
  FileKind,
  FormatType,
  Priority,
  RelationRole,
  Status,
  Warning,
} from '@visualspec/protocol';

export type { FileKind, Priority, Status };

export interface DiscoveredFile {
  /** Percorso relativo alla cartella del progetto, con `/`. */
  path: string;
  kind: FileKind;
  /** Per i file di requisito, di ADR e di piano: il numero preso dal nome del file. */
  number?: number[];
}

/** Un riferimento come compare nel documento, non ancora risolto (model.md, sezione 4). */
export interface RawReference {
  form: 'link' | 'text';
  /** Identificatore normalizzato della destinazione: `Req-1.2`, `ADR-001`, `ADR-001/D2`, `PLAN-1`. */
  target: string;
  /** `Req-N.*`: il requisito e tutti i suoi discendenti (solo negli attributi; format.md, sezione 6.3). */
  subtree: boolean;
  line: number;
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

interface ElementBase {
  id: string;
  /** Ruolo e tipo del formato (ADR-012 D2). */
  role: ElementRole;
  formatType: FormatType;
  /** Intestazione del nodo (Requisito 3.1): per questo formato l'identificatore, `D2` per una decisione. */
  header: string;
  /** Titolo in testo semplice, senza numero né separatore. */
  title: string;
  path: string;
  line: number;
  lineStart: number;
  lineEnd: number;
  /** Testo markdown dell'elemento, senza il titolo (per un ADR comprende le sue decisioni). */
  text: string;
  attributes: Attribute[];
  /** Riferimenti scritti nel testo dell'elemento: citazioni (format.md, sezione 6.2). */
  references: RawReference[];
}

export interface RequirementElement extends ElementBase {
  kind: 'requirement';
  number: number[];
  status?: Status;
  priority?: Priority;
  /** Padre nella gerarchia (format.md, sezione 3.4); assegnato dalla lettura del progetto. */
  parent?: string;
}

export type SectionType =
  'contesto' | 'opzioni' | 'decisioni' | 'conseguenze' | 'addendum' | 'altra';

export interface Section {
  type: SectionType;
  title: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

export interface AdrElement extends ElementBase {
  kind: 'adr';
  number: number;
  status?: Status;
  date?: string;
  sections: Section[];
  /** Identificatori delle decisioni, nell'ordine del documento. */
  decisions: string[];
}

export interface DecisionElement extends ElementBase {
  kind: 'decision';
  adr: string;
  number: number;
  /** Inizio del testo, per le decisioni senza titolo (testo libero, voci di elenco lunghe). */
  summary?: string;
}

export interface PlanElement extends ElementBase {
  kind: 'plan';
  number: number;
  status?: Status;
  date?: string;
}

export type Element = RequirementElement | AdrElement | DecisionElement | PlanElement;

export interface DocumentContent {
  path: string;
  kind: FileKind;
  /** Titolo del documento, per i file che ne hanno uno proprio (`requirements.md`, `decisions.md`). */
  title?: string;
  elements: Element[];
  warnings: Warning[];
}

export interface ProjectContent {
  /** Cartella delle specifiche, relativa al progetto: `spec` oppure `''` (format.md, sezione 1). */
  specRoot: string;
  files: DiscoveredFile[];
  documents: DocumentContent[];
  /** Elementi del progetto senza duplicati: per ogni identificatore vale il primo trovato (Requisiti 21.3, 21.4, 21.7). */
  elements: Map<string, Element>;
  warnings: Warning[];
}

/** Il punto di un documento da cui nasce una relazione (model.md, sezione 4). */
export interface RelationSource {
  path: string;
  line: number;
  form: 'link' | 'text';
  /** Nome dell'attributo di relazione, così come è scritto; assente per le citazioni. */
  attribute?: string;
  /** Per le relazioni nate da `Req-N.*`: l'identificatore di `Req-N` (format.md, sezione 6.3). */
  subtree?: string;
}

/**
 * Un legame orientato tra due elementi, ricavato da uno o più riferimenti risolti con la stessa origine, la stessa
 * destinazione e lo stesso tipo (model.md, sezione 4).
 */
export interface Relation {
  from: string;
  to: string;
  /** Tipo normalizzato, senza spazi (model.md, sezione 5): `correlato`, `deriva-da`, ..., `citazione`. */
  type: string;
  /** Nome da mostrare: il nome italiano per i tipi noti, il nome dell'attributo per gli altri. */
  label: string;
  /** Ruolo (ADR-012 D2): il tipo noto omonimo, `citazione`, oppure `correlato` per i nomi non riconosciuti. */
  role: RelationRole;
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
  /** Figli diretti di ogni requisito (format.md, sezione 3.4). */
  children: Map<string, string[]>;
  /** ADR superati, per stato o per una relazione di sostituzione (model.md, sezione 3). */
  superseded: Set<string>;
  /** Tutti gli avvisi: quelli della lettura e quelli della risoluzione. */
  warnings: Warning[];
}
