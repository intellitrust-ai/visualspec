// The format adapters (ADR-015 D2), in the order they are offered to the user.

import type { FormatAdapter } from './adapter';
import { architectureCentric } from './architecture-centric';
import { openspec } from './openspec';

export const ADAPTERS: readonly FormatAdapter[] = [architectureCentric, openspec];

/**
 * The first adapter: it reads a document when no other is named, and serves a project without recognised documents
 * (ADR-012 D4).
 */
export const DEFAULT_ADAPTER: FormatAdapter = architectureCentric;
