import { parseNumber } from './ids';
import type { DiscoveredFile } from '../../model/types';

/**
 * Riconosce i file del progetto (format.md, sezione 1; Requisito 8.1). Riceve tutti i percorsi del progetto, relativi
 * alla sua cartella e separati da `/`, e restituisce quelli della cartella delle specifiche con il loro tipo.
 */
export function discoverFiles(paths: string[]): { specRoot: string; files: DiscoveredFile[] } {
  const specRoot = paths.some((p) => p.startsWith('spec/')) ? 'spec' : '';
  const prefix = specRoot ? `${specRoot}/` : '';
  const files: DiscoveredFile[] = [];
  for (const path of [...paths].sort()) {
    if (!path.startsWith(prefix)) continue;
    const rel = path.slice(prefix.length);
    const parts = rel.split('/');
    // Cartelle e file nascosti, e le dipendenze (format.md, sezione 1).
    if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) continue;
    const file = classify(parts);
    if (file) files.push({ path, ...file });
  }
  return { specRoot, files };
}

/**
 * Nomi delle cartelle dei requisiti, degli ADR e dei piani, in minuscolo (format.md, sezione 1). Il primo è il nome
 * principale; l'ordine è anche quello in cui si cercano gli elementi tra due duplicati.
 */
export const REQUIREMENT_FOLDERS = ['requirements', 'analysis', 'intents'] as const;
export const ADR_FOLDERS = ['decisions', 'design', 'adr'] as const;
export const PLAN_FOLDERS = ['plans', 'implementation', 'tasks'] as const;

const REQ_FILE = /^req-(\d+(?:\.\d+)*)(?=-|$)/i;
const ADR_FILE = /^(?:adr-)?(\d+)(?=-|$)/i;
const PLAN_FILE = /^plan-(\d+)(?=-|$)/i;

function classify(parts: string[]): Omit<DiscoveredFile, 'path'> | undefined {
  const name = parts[parts.length - 1]!;
  const dir = parts.length === 2 ? parts[0]!.toLowerCase() : parts.length === 1 ? '' : undefined;
  const lower = name.toLowerCase();
  if (lower.endsWith('.mermaid')) return { kind: 'diagram' };
  if (dir === '' && lower === 'visualspec.layout') return { kind: 'layout' };
  if (!lower.endsWith('.md')) return undefined;
  const stem = name.slice(0, -3);

  if (dir === '' && lower === 'requirements.md') return { kind: 'requirements' };
  if (dir === '' && lower === 'decisions.md') return { kind: 'decisions' };
  let m: RegExpExecArray | null;
  if (isIn(REQUIREMENT_FOLDERS, dir) && (m = REQ_FILE.exec(stem))) {
    return { kind: 'requirement-file', number: parseNumber(m[1]!) };
  }
  if (isIn(ADR_FOLDERS, dir) && (m = ADR_FILE.exec(stem))) {
    return { kind: 'adr-file', number: [Number.parseInt(m[1]!, 10)] };
  }
  if (isIn(PLAN_FOLDERS, dir) && (m = PLAN_FILE.exec(stem))) {
    return { kind: 'plan-file', number: [Number.parseInt(m[1]!, 10)] };
  }
  return { kind: 'markdown' };
}

export function isIn(folders: readonly string[], dir: string | undefined): boolean {
  return dir !== undefined && folders.includes(dir);
}

/** Ordine in cui si cercano gli elementi, per decidere quale vale tra due duplicati (Requisiti 21.3, 21.4, 21.7). */
export function readingOrder(f: DiscoveredFile): number {
  const dir = f.path.split('/').slice(-2, -1)[0]?.toLowerCase() ?? '';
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
