// Chiave della licenza PrimeUI, sostituita al momento della build da `scripts/ng.mjs` (ADR-005 D4).
declare const PRIMEUI_LICENSE: string | undefined;

export const primeuiLicense = (): string | undefined =>
  typeof PRIMEUI_LICENSE === 'string' && PRIMEUI_LICENSE ? PRIMEUI_LICENSE : undefined;
