import type { RelationRole } from '@visualspec/protocol';
import type { Element, ProjectRead, Warning } from '../read/types';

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
  read: ProjectRead;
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
