// L'interfaccia di un adattatore di formato (ADR-015 D2, D4): ciò che la pipeline generica chiede a un formato. Ogni
// metodo è una funzione pura; un adattatore è un oggetto che la implementa, senza ereditarietà.

import type { ElementRole, ViewId, ViewOptions } from '@visualspec/protocol';
import type { LineScanner } from '../kit/inline';
import type { Parsed } from '../kit/parse';
import type {
  DocumentContent,
  Element,
  FileClaim,
  ProjectContent,
  Relation,
  RelationKind,
  ResolvedProject,
  Warning,
} from '../model/types';

/** Identificatore stabile di un formato. */
export type FormatId = string;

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
  /** Gli elementi superati (per un ADR: model.md, sezione 3). */
  superseded: Set<string>;
}

/** Come un file compare nell'elenco dei file (Requisito 4). */
export interface FileView {
  /** L'elemento principale del file, se è stato letto e vale (non è un duplicato scartato). */
  element?: Element;
  /** Il titolo del file, se non è quello del documento. */
  title?: string;
  /** Elementi elencati sotto il file, ciascuno selezionabile (gli ADR di `decisions.md`). */
  entries?: Element[];
  /** La vista grafica del file. */
  view?: ViewId;
}

/** Le viste del formato (model.md, sezione 5). */
export interface ViewCatalog {
  /** Tutte le viste, nell'ordine dell'elenco dei file: prima quelle di raccolta. */
  ids: readonly ViewId[];
  /** Le viste di raccolta in cima all'elenco, con il ruolo dei loro elementi; la vista d'insieme non ne ha. */
  collections: ReadonlyMap<ViewId, ElementRole | undefined>;
  /** Gli elementi che hanno un nodo interno nella vista; `undefined` se la vista non esiste. */
  internal(id: ViewId, options: ViewOptions): ReadonlySet<string> | undefined;
  /** La vista del documento che contiene un elemento: quella che si apre dal suo nodo esterno (Requisito 4). */
  viewOf(e: Element): ViewId;
  /** Come un documento compare nell'elenco dei file. */
  file(document: DocumentContent | undefined, claim: FileClaim): FileView;
}

export interface FormatAdapter {
  id: FormatId;
  /**
   * Il file è suo? `relative` è il percorso relativo alla cartella delle specifiche. Restituisce il tipo di documento
   * e i dati che servono a leggerlo; `undefined` se il file è un documento markdown qualsiasi.
   */
  claim(relative: string): Omit<FileClaim, 'path'> | undefined;
  /**
   * Legge un documento: pura, produce elementi e riferimenti grezzi (ADR-006 D3). Gli avvisi li aggiunge a `warnings`,
   * che è della pipeline: se la lettura si interrompe per un errore imprevisto, quelli già trovati restano.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /** Controlli e legami tra documenti: duplicati, contenitori, avvisi di assenza. */
  link(documents: readonly DocumentContent[]): FormatContent;
  /** Come si riconoscono i riferimenti in un documento letto (ADR-006 D1). */
  references(document: DocumentContent): ReferenceScanner;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`). */
  identifiers(text: string): string[];
  /** La relazione scritta nell'attributo `attribute` dell'elemento `element`. */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Le regole di risoluzione proprie del formato. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
  /** Le viste del formato. */
  views(project: ResolvedProject): ViewCatalog;
}
