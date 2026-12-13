// OpenSpec's synthetic identifiers (ADR-014 D3): the model and the layout need them, they are not shown.

/**
 * The normalised name of a requirement: in lower case, with every run of characters other than letters and digits
 * replaced by `-`, without `-` at the start and end.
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
/** A design decision: `label` is its identifier in the change (`D1`, `D5b`). */
export const decisionId = (change: string, label: string) => `change:${change}/${label}`;
/**
 * A synthetic identifier as it is shown, without the prefix (`auth/user-auth#user-login`): for the target of an
 * unresolved reference, which has no header (ADR-015 D4).
 */
export const shownId = (id: string) => id.replace(/^(?:cap|change):/, '');
