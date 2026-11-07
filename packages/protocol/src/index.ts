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
