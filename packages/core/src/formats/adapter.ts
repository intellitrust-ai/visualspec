// L'interfaccia di un adattatore di formato (ADR-015 D2, D4): ciò che la pipeline generica chiede a un formato. Ogni
// metodo è una funzione pura; un adattatore è un oggetto che la implementa, senza ereditarietà.

import type {
  Certainty,
  FormatDescription,
  FormatId,
  Language,
  LocalizedText,
  ViewId,
  ViewOptions,
} from '@visualspec/protocol';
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
  /** Il tipo che ne dà l'icona, per un file senza elemento principale (i compiti di una change). */
  type?: string;
}

/** Una vista di raccolta: il suo nome nelle due lingue e i tipi dei suoi elementi (il primo ne dà l'icona). */
export interface Collection {
  label: LocalizedText;
  types: readonly string[];
}

/** Il nodo che rappresenta un elemento esterno in una vista, e la vista che apre. */
export interface Representative {
  node: string;
  view?: ViewId;
}

/** Le viste del formato (model.md, sezione 5). La vista d'insieme è della pipeline. */
export interface ViewCatalog {
  /** Tutte le viste, nell'ordine dell'elenco dei file: prima quelle di raccolta. */
  ids: readonly ViewId[];
  /** Le viste di raccolta in cima all'elenco, nell'ordine, con il loro nome e i ruoli dei loro elementi. */
  collections: ReadonlyMap<ViewId, Collection>;
  /** Gli elementi che hanno un nodo interno nella vista; `undefined` se la vista non esiste. */
  internal(id: ViewId, options: ViewOptions): ReadonlySet<string> | undefined;
  /** La vista del documento che contiene un elemento: quella che si apre dal suo nodo esterno (Requisito 4). */
  viewOf(e: Element): ViewId;
  /**
   * Il nodo che rappresenta un elemento esterno nella vista, quando non è il suo, e la vista che quel nodo apre se non
   * è quella del suo elemento (model.md, sezione 5); `undefined` se l'elemento ha il suo nodo. Un nodo interno alla
   * vista non rappresenta altri elementi: la pipeline lo ignora. Le decisioni seguono il loro contenitore senza
   * chiederlo all'adattatore.
   */
  represent?(view: ViewId, e: Element): Representative | undefined;
  /** Come un documento compare nell'elenco dei file. */
  file(document: DocumentContent | undefined, claim: FileClaim): FileView;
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
  /** Controlli e legami tra i documenti che ha rivendicato: duplicati, contenitori, avvisi di assenza. */
  link(documents: readonly DocumentContent[]): FormatContent;
  /** Come si riconoscono i riferimenti in un documento letto del progetto (ADR-006 D1). */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`). */
  identifiers(text: string): string[];
  /** La relazione scritta nell'attributo `attribute` dell'elemento `element`. */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Le regole di risoluzione proprie del formato. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
  /** Le viste del formato. */
  views(project: ResolvedProject): ViewCatalog;
}
