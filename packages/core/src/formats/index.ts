// Gli adattatori dei formati (ADR-015 D2), nell'ordine in cui si propongono all'utente.

import type { FormatAdapter } from './adapter';
import { architectureCentric } from './architecture-centric';
import { openspec } from './openspec';

export const ADAPTERS: readonly FormatAdapter[] = [architectureCentric, openspec];

/**
 * Il primo adattatore: legge un documento quando non se ne indica un altro, e serve un progetto senza documenti
 * riconosciuti (ADR-012 D4).
 */
export const DEFAULT_ADAPTER: FormatAdapter = architectureCentric;
