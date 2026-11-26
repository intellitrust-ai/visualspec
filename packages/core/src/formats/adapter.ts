// L'interfaccia di un adattatore di formato (ADR-015 D2, D4): ciò che la pipeline generica chiede a un formato. Ogni
// metodo è una funzione pura; un adattatore è un oggetto che la implementa, senza ereditarietà.

import type {
  Certainty,
  ElementRole,
  FormatCategory,
  FormatId,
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

export type { Certainty, FormatCategory, FormatId };

/** Le due categorie, nell'ordine in cui rivendicano i file e in cui si compongono (ADR-012 D3). */
export const CATEGORIES: readonly FormatCategory[] = ['specifications', 'architecture-decisions'];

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

/** Una vista di raccolta: il suo nome nelle due lingue e i ruoli dei suoi elementi (il primo ne dà l'icona). */
export interface Collection {
  label: LocalizedText;
  roles: readonly ElementRole[];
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
  /** Le categorie che sa servire (ADR-012 D3). */
  categories: readonly FormatCategory[];
  /**
   * La cartella dei suoi documenti, relativa al progetto (`''` è il progetto), data la cartella delle specifiche e le
   * cartelle che il progetto ha in cima (`has`).
   */
  root(specRoot: string, has: (folder: string) => boolean): string;
  /** Quanto è certo, per ciascuna categoria, che il progetto contenga documenti nel suo formato (ADR-012 D4). */
  detect(input: DetectInput): Partial<Record<FormatCategory, Certainty>>;
  /**
   * Il file è suo, per le categorie in cui è attivo? `relative` è il percorso relativo alla sua cartella. Restituisce
   * il tipo di documento e i dati che servono a leggerlo; `undefined` se il file è un documento markdown qualsiasi.
   */
  claim(
    relative: string,
    categories: ReadonlySet<FormatCategory>,
  ): Omit<FileClaim, 'path' | 'format'> | undefined;
  /**
   * Legge un documento: pura, produce elementi e riferimenti grezzi (ADR-006 D3). Gli avvisi li aggiunge a `warnings`,
   * che è della pipeline: se la lettura si interrompe per un errore imprevisto, quelli già trovati restano.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /**
   * Controlli e legami tra i documenti che ha rivendicato, per le categorie in cui è attivo: duplicati, contenitori,
   * avvisi di assenza.
   */
  link(
    documents: readonly DocumentContent[],
    categories: ReadonlySet<FormatCategory>,
  ): FormatContent;
  /** Come si riconoscono i riferimenti in un documento letto del progetto (ADR-006 D1). */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /**
   * L'elemento indicato da un link scritto in un altro formato (ADR-012 D5): il file, relativo al progetto, e
   * l'ancora (vuota se non c'è); `undefined` se il link non indica un elemento.
   */
  locate(path: string, anchor: string, project: ProjectContent): string | undefined;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`). */
  identifiers(text: string): string[];
  /** La relazione scritta nell'attributo `attribute` dell'elemento `element`. */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Le regole di risoluzione proprie del formato. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
  /** Le viste del formato. */
  views(project: ResolvedProject): ViewCatalog;
}
