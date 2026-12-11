import { parseNumber } from './ids';
import type { AcClaim } from './types';

/**
 * Names of the requirement, ADR and plan folders, in lower case (format-archcentric.md, section 1). The first is the
 * main name; the order is also the one in which elements are looked for between two duplicates.
 */
export const REQUIREMENT_FOLDERS = ['requirements', 'analysis', 'intents'] as const;
export const ADR_FOLDERS = ['decisions', 'design', 'adr'] as const;
export const PLAN_FOLDERS = ['plans', 'implementation', 'tasks'] as const;

const REQ_FILE = /^req-(\d+(?:\.\d+)*)(?=-|$)/i;
const ADR_FILE = /^(?:adr-)?(\d+)(?=-|$)/i;
const PLAN_FILE = /^plan-(\d+)(?=-|$)/i;

/**
 * The format's files (format-archcentric.md, section 1; Requirement 8.1), from the path relative to the spec folder:
 * `requirements.md` and `decisions.md` at the top, the requirement, ADR and plan files in their folders. Other
 * markdown documents are not its own (ADR-013 D3).
 */
export function claim(relative: string): Omit<AcClaim, 'path' | 'format'> | undefined {
  const parts = relative.split('/');
  const name = parts[parts.length - 1]!;
  // The top folder: element files can also be in its subfolders, at any depth (ADR-013 D3).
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

/** Order in which elements are looked for, to decide which of two duplicates counts (Requirements 21.3, 21.4, 21.7). */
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
