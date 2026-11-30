// Gli identificatori sintetici di OpenSpec (ADR-014 D3): servono al modello e al layout, non si mostrano.

/**
 * Il nome normalizzato di un requisito: in minuscolo, con ogni sequenza di caratteri diversi da lettere e cifre
 * sostituita da `-`, senza `-` all'inizio e alla fine.
 */
export const normalizeName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

export const capabilityId = (path: string) => `cap:${path}`;
export const requirementId = (capability: string, name: string) =>
  `cap:${capability}#${normalizeName(name)}`;
export const changeId = (name: string) => `change:${name}`;
export const decisionId = (change: string, n: number) => `change:${change}/D${n}`;
/** La vista di una delta: la change e il percorso della capability nella change (ADR-014 D7). */
export const deltaViewId = (change: string, capability: string) =>
  `change:${change}/specs/${capability}`;

/**
 * Un identificatore sintetico come si mostra, senza il prefisso (`auth/user-auth#user-login`): per la destinazione di
 * un riferimento non risolto, che non ha un'intestazione (ADR-015 D4).
 */
export const shownId = (id: string) => id.replace(/^(?:cap|change):/, '');
