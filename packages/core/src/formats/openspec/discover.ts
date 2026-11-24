import type { Certainty, FormatCategory } from '@visualspec/protocol';
import type { DetectInput } from '../adapter';
import type { ChangeFolder, OsClaim, OsType } from './types';

/** La cartella del formato, relativa al progetto (ADR-014 D1). */
export const ROOT = 'openspec';

const ARCHIVED = /^(\d{4}-\d{2}-\d{2})-(.+)$/;

/** I file di una change dello schema predefinito (ADR-014 D8), oltre alle delta. */
const CHANGE_FILES: ReadonlyMap<string, OsType> = new Map([
  ['proposal.md', 'proposal'],
  ['design.md', 'design'],
  ['tasks.md', 'tasks'],
]);

/**
 * Il riconoscimento (ADR-014 D1): certo per le specifiche se `openspec/` contiene `specs/` o `changes/`, una cartella
 * che nessun altro formato noto usa.
 */
export function detect(input: DetectInput): Partial<Record<FormatCategory, Certainty>> {
  const found = input.paths.some((p) => p.startsWith('specs/') || p.startsWith('changes/'));
  return found ? { specifiche: 'certo' } : {};
}

/**
 * I file del formato (ADR-014 D1), dal percorso relativo a `openspec/`: le spec delle capability in `specs/`, e
 * proposta, design, compiti e delta delle change in `changes/`, in corso o archiviate. Gli altri file sotto
 * `openspec/` sono documenti markdown qualsiasi. Il formato serve solo le specifiche.
 */
export function claim(
  relative: string,
  categories: ReadonlySet<FormatCategory>,
): Omit<OsClaim, 'path' | 'format'> | undefined {
  const parts = relative.split('/');
  if (!categories.has('specifiche') || !relative.toLowerCase().endsWith('.md')) return undefined;

  if (parts[0] === 'specs') {
    const capability = parts.slice(1, -1).join('/');
    if (!capability || parts[parts.length - 1] !== 'spec.md') return undefined;
    return { kind: 'document', type: 'capability', role: 'gruppo', capability };
  }
  if (parts[0] !== 'changes') return undefined;
  const archived = parts[1] === 'archive';
  const folder = archived ? parts[2] : parts[1];
  const inner = parts.slice(archived ? 3 : 2);
  if (!folder || !inner.length) return undefined;
  const dated = archived ? ARCHIVED.exec(folder) : null;
  const change: ChangeFolder = {
    name: dated ? dated[2]! : folder,
    folder,
    archived,
    ...(dated ? { date: dated[1]! } : {}),
  };
  const base = { kind: 'document', role: 'cambiamento', change } as const;
  if (inner.length === 1) {
    const type = CHANGE_FILES.get(inner[0]!);
    return type ? { ...base, type } : undefined;
  }
  const capability = inner.slice(1, -1).join('/');
  if (inner[0] !== 'specs' || !capability || inner[inner.length - 1] !== 'spec.md')
    return undefined;
  return { ...base, type: 'delta', capability };
}

/** La chiave della cartella di una change: due cartelle con lo stesso nome di change sono duplicati. */
export const folderKey = (c: ChangeFolder) => `${c.archived ? 'archive/' : ''}${c.folder}`;
