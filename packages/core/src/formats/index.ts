// Gli adattatori dei formati (ADR-015 D2), nell'ordine in cui si propongono all'utente.

import type { FormatAdapter } from './adapter';
import { architectureCentric } from './architecture-centric';

export const ADAPTERS: readonly FormatAdapter[] = [architectureCentric];

/** L'adattatore attivo finché i formati non si compongono (PLAN-2, tappa 4). */
export const DEFAULT_ADAPTER: FormatAdapter = architectureCentric;
