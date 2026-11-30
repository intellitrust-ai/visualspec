import { parseNumber } from './ids';
import type { AcClaim } from './types';

/**
 * Nomi delle cartelle dei requisiti, degli ADR e dei piani, in minuscolo (format-archcentric.md, sezione 1). Il primo è il nome
 * principale; l'ordine è anche quello in cui si cercano gli elementi tra due duplicati.
 */
export const REQUIREMENT_FOLDERS = ['requirements', 'analysis', 'intents'] as const;
export const ADR_FOLDERS = ['decisions', 'design', 'adr'] as const;
export const PLAN_FOLDERS = ['plans', 'implementation', 'tasks'] as const;

const REQ_FILE = /^req-(\d+(?:\.\d+)*)(?=-|$)/i;
const ADR_FILE = /^(?:adr-)?(\d+)(?=-|$)/i;
const PLAN_FILE = /^plan-(\d+)(?=-|$)/i;

/**
 * I file del formato (format-archcentric.md, sezione 1; Requisito 8.1), dal percorso relativo alla cartella delle specifiche:
 * `requirements.md` e `decisions.md` in cima, i file di requisito, di ADR e di piano nelle loro cartelle. Gli altri
 * documenti markdown non sono suoi (ADR-013 D3).
 */
export function claim(relative: string): Omit<AcClaim, 'path' | 'format'> | undefined {
  const parts = relative.split('/');
  const name = parts[parts.length - 1]!;
  // La cartella in cima: i file di elementi possono stare anche in sue sottocartelle, a qualunque profondità (ADR-013 D3).
  const dir = parts.length === 1 ? '' : parts[0]!.toLowerCase();
  const top = parts.length === 1;
  const lower = name.toLowerCase();
  if (!lower.endsWith('.md')) return undefined;
  const stem = name.slice(0, -3);

  if (top && lower === 'requirements.md') return { kind: 'requirements' };
  if (top && lower === 'decisions.md') return { kind: 'decisions' };
  let m: RegExpExecArray | null;
  if (isIn(REQUIREMENT_FOLDERS, dir) && (m = REQ_FILE.exec(stem))) {
    return { kind: 'requirement-file', number: parseNumber(m[1]!), area: dir };
  }
  if (isIn(ADR_FOLDERS, dir) && (m = ADR_FILE.exec(stem))) {
    return { kind: 'adr-file', number: [Number.parseInt(m[1]!, 10)], area: dir };
  }
  if (isIn(PLAN_FOLDERS, dir) && (m = PLAN_FILE.exec(stem))) {
    return { kind: 'plan-file', number: [Number.parseInt(m[1]!, 10)], area: dir };
  }
  return undefined;
}

export function isIn(folders: readonly string[], dir: string | undefined): boolean {
  return dir !== undefined && folders.includes(dir);
}

/** Ordine in cui si cercano gli elementi, per decidere quale vale tra due duplicati (Requisiti 21.3, 21.4, 21.7). */
export function readingOrder(f: { kind: AcClaim['kind']; area?: string }): number {
  const dir = f.area ?? '';
  switch (f.kind) {
    case 'requirements':
      return 0;
    case 'requirement-file':
      return 1 + REQUIREMENT_FOLDERS.indexOf(dir as never);
    case 'decisions':
      return 4;
    case 'adr-file':
      return 5 + ADR_FOLDERS.indexOf(dir as never);
    case 'plan-file':
      return 8 + PLAN_FOLDERS.indexOf(dir as never);
    default:
      return 11;
  }
}
