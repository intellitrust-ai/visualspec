// I file e gli elementi del formato OpenSpec (ADR-014): il modello generico con i campi propri del formato, che solo
// l'adattatore usa (ADR-015 D4).

import type {
  DocumentContent,
  Element,
  FileClaim,
  Progress,
  RawReference,
} from '../../model/types';

/** Il tipo di un documento di OpenSpec. */
export type OsType = 'capability' | 'proposal' | 'design' | 'tasks' | 'delta';

/** La cartella di una change, in corso o archiviata (`changes/archive/AAAA-MM-GG-<nome>/`). */
export interface ChangeFolder {
  /** Il nome della change, senza la data dell'archivio. */
  name: string;
  /** Il nome della cartella, con la data per una change archiviata. */
  folder: string;
  archived: boolean;
  /** La data dell'archiviazione, `AAAA-MM-GG`. */
  date?: string;
}

/** Un file del formato: il tipo, la capability della spec o della delta e la change che lo contiene. */
export interface OsClaim extends FileClaim {
  kind: 'document';
  type: OsType;
  /** Il percorso della capability sotto `specs/` (`auth/user-auth`), per una spec e per una delta. */
  capability?: string;
  change?: ChangeFolder;
}

/** Le operazioni di una delta (ADR-014 D5). */
export type Operation = 'ADDED' | 'MODIFIED' | 'REMOVED' | 'RENAMED';

/** Un requisito di una delta: l'operazione e il requisito che tocca. */
export interface Delta {
  operation: Operation;
  /** Il requisito toccato; per una rinomina, quello con il nome nuovo. */
  target: string;
  /** Per una rinomina, il requisito con il nome di prima. */
  from?: string;
  /** Il nome del requisito toccato, come è scritto: quello di prima per una rinomina. */
  name: string;
  /** Riga (da 1) del requisito o della rinomina. */
  line: number;
  /** Le righe del requisito nella delta, per un'aggiunta o una modifica: per un `MODIFIED` sono il testo proposto. */
  lineStart?: number;
  lineEnd?: number;
}

/** Lo scopo (`## Purpose`) scritto in una delta: il testo di una capability che esiste solo nelle delta. */
export interface Purpose {
  line: number;
  lineStart: number;
  lineEnd: number;
  text: string;
}

export interface OsDocument extends DocumentContent {
  type: OsType;
  capability?: string;
  change?: ChangeFolder;
  /** Le delta di un file delta. */
  deltas?: Delta[];
  /** Lo scopo di un file delta. */
  purpose?: Purpose;
  /** Le caselle di `tasks.md`. */
  progress?: Progress;
}

/** Un elemento del formato, con la change che lo contiene e le citazioni scritte nel suo testo. */
export interface OsElement extends Element {
  change?: ChangeFolder;
  /**
   * Le citazioni scritte nel testo dell'elemento, con le ancore com'erano scritte: `references` ne ricava i requisiti
   * indicati e vi aggiunge i legami delle delta (`link`), e si ricalcola a ogni lettura del progetto.
   */
  citations?: RawReference[];
}

export const os = (e: Element) => e as OsElement;
