// Il "documento letto" (model.md, sezioni 2-4; ADR-006 D3): elementi, attributi, riferimenti grezzi e avvisi.
// Convenzione sulle righe: `line` è da 1 (come la mostra un editor), `lineStart`/`lineEnd` sono da 0 con la fine
// esclusa (come la `map` di markdown-it).

import type { Priority, Status } from '@visualspec/protocol';

export type { Priority, Status };

/** Come un file è stato riconosciuto (format.md, sezione 1). */
export type FileKind =
  | 'requirements' // requirements.md
  | 'requirement-file' // requirements/REQ-N-*.md
  | 'decisions' // decisions.md
  | 'adr-file' // decisions/ o adr/, un ADR per file
  | 'plan-file' // plans/PLAN-N-*.md
  | 'markdown' // altro documento markdown
  | 'diagram' // *.mermaid
  | 'layout'; // visualspec.layout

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

export type WarningKind =
  | 'titolo-non-riconosciuto'
  | 'titolo-mancante'
  | 'numero-diverso'
  | 'titolo-livello-1-in-piu'
  | 'figlio-fuori-dal-file'
  | 'valore-non-riconosciuto'
  | 'requisito-duplicato'
  | 'adr-duplicato'
  | 'decisione-duplicata'
  | 'piano-duplicato'
  | 'elenco-non-continuo'
  | 'requisiti-mancanti'
  | 'adr-mancanti'
  | 'riferimento-non-risolto'
  | 'errore-interno';

export interface Warning {
  kind: WarningKind;
  message: string;
  /** Vuoto per gli avvisi che riguardano il progetto intero. */
  path: string;
  line?: number;
  /** Identificatore dell'elemento coinvolto, se c'è. */
  element?: string;
}

interface ElementBase {
  id: string;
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

export interface DocumentRead {
  path: string;
  kind: FileKind;
  /** Titolo del documento, per i file che ne hanno uno proprio (`requirements.md`, `decisions.md`). */
  title?: string;
  elements: Element[];
  warnings: Warning[];
}

export interface ProjectRead {
  /** Cartella delle specifiche, relativa al progetto: `spec` oppure `''` (format.md, sezione 1). */
  specRoot: string;
  files: DiscoveredFile[];
  documents: DocumentRead[];
  /** Elementi del progetto senza duplicati: per ogni identificatore vale il primo trovato (Requisiti 1.3, 2.1, 17). */
  elements: Map<string, Element>;
  warnings: Warning[];
}
