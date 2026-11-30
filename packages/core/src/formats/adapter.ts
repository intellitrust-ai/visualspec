// L'interfaccia di un adattatore di formato (ADR-015 D2, D4): ciò che la pipeline generica chiede a un formato. Ogni
// metodo è una funzione pura; un adattatore è un oggetto che la implementa, senza ereditarietà.

import type { Certainty, FormatDescription, FormatId, Language } from '@visualspec/protocol';
import type { LineScanner } from '../kit/inline';
import type { Parsed } from '../kit/parse';
import type {
  DocumentContent,
  Element,
  FileClaim,
  ProjectContent,
  Relation,
  RelationKind,
  Warning,
} from '../model/types';

export type { Certainty, FormatId };

/**
 * Ciò che un adattatore guarda per riconoscere il suo formato (ADR-012 D4): i percorsi dei file della sua cartella,
 * relativi a essa, e la struttura dei pochi file che deve leggere.
 */
export interface DetectInput {
  /** La cartella del formato (`root`), relativa al progetto: `''` se i documenti stanno nel progetto stesso. */
  root: string;
  /** I percorsi dei file della cartella del formato, relativi a essa. */
  paths: readonly string[];
  /** La struttura di un file della sua cartella (percorso relativo a essa); `undefined` se non è un testo letto. */
  parse(relative: string): Parsed | undefined;
}

/** Il risultato di `link`: gli elementi del formato senza duplicati, con i legami tra documenti, e gli avvisi. */
export interface FormatContent {
  elements: Map<string, Element>;
  warnings: Warning[];
}

/** Il riconoscimento dei riferimenti in un documento, riga per riga (da 0). */
export interface ReferenceScanner {
  at(line: number): LineScanner;
}

/** La relazione scritta in un attributo, e se i riferimenti a un sottoalbero (`Req-N.*`) vi si espandono. */
export interface AttributeRelation {
  kind: RelationKind;
  subtrees: boolean;
}

/** Le regole di risoluzione proprie del formato, applicate alle relazioni già risolte. */
export interface FormatResolution {
  /** Gli stati effettivi che le regole del formato danno ad alcuni elementi (un ADR superato: model.md, sezione 3). */
  statuses: Map<string, string>;
}

export interface FormatAdapter {
  id: FormatId;
  /** Il nome da mostrare, uguale nelle due lingue. */
  name: string;
  /**
   * La cartella dei suoi documenti, relativa al progetto (`''` è il progetto), data la cartella delle specifiche e le
   * cartelle che il progetto ha in cima (`has`).
   */
  root(specRoot: string, has: (folder: string) => boolean): string;
  /**
   * La descrizione del formato nella lingua chiesta (ADR-012 D3): tipi con il loro contenuto e il loro aspetto, tipi di
   * relazione, stati, attributi, testi degli avvisi del formato. Non dipende dal progetto.
   */
  describe(language: Language): FormatDescription;
  /** Quanto è certo che il progetto sia nel suo formato (ADR-012 D4); `undefined` se non lo è. */
  detect(input: DetectInput): Certainty | undefined;
  /**
   * Il file è suo? `relative` è il percorso relativo alla sua cartella. Restituisce il tipo di documento e i dati che
   * servono a leggerlo; `undefined` se il file è un documento markdown qualsiasi.
   */
  claim(relative: string): Omit<FileClaim, 'path' | 'format'> | undefined;
  /**
   * Legge un documento: pura, produce elementi e riferimenti grezzi (ADR-006 D3). Gli avvisi li aggiunge a `warnings`,
   * che è della pipeline: se la lettura si interrompe per un errore imprevisto, quelli già trovati restano.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /**
   * Controlli e legami tra i documenti che ha rivendicato: duplicati, contenitori, la cartella che è un elemento
   * (`folder`), avvisi di assenza.
   */
  link(documents: readonly DocumentContent[]): FormatContent;
  /** Come si riconoscono i riferimenti in un documento letto del progetto (ADR-006 D1). */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`). */
  identifiers(text: string): string[];
  /** La relazione scritta nell'attributo `attribute` dell'elemento `element`. */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Le regole di risoluzione proprie del formato. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
}
