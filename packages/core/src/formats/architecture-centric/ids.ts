// Identifiers (format-archcentric.md, section 5): they derive only from the numbers, which are numeric values.

export const parseNumber = (s: string): number[] => s.split('.').map((p) => Number.parseInt(p, 10));

export const reqId = (n: number[]) => `Req-${n.join('.')}`;
export const adrId = (n: number) => `ADR-${String(n).padStart(3, '0')}`;
export const decisionId = (adr: number, d: number) => `${adrId(adr)}/D${d}`;
export const planId = (n: number) => `PLAN-${n}`;

/** `a` is a proper prefix of `b` (requirement hierarchy, format-archcentric.md section 3.4). */
export function isPrefix(a: number[], b: number[]): boolean {
  return a.length < b.length && a.every((x, i) => x === b[i]);
}
