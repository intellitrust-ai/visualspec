import type { ChangeFolder, OsClaim, OsType } from './types';

const ARCHIVED = /^(\d{4}-\d{2}-\d{2})-(.+)$/;

/** I file di una change dello schema predefinito (ADR-014 D8), oltre alle delta. */
const CHANGE_FILES: ReadonlyMap<string, OsType> = new Map([
  ['proposal.md', 'proposal'],
  ['design.md', 'design'],
  ['tasks.md', 'tasks'],
]);

/**
 * I file del formato (ADR-014 D1), dal percorso relativo alla cartella delle specifiche: le spec delle capability in
 * `openspec/specs/`, e proposta, design, compiti e delta delle change in `openspec/changes/`, in corso o archiviate.
 * Gli altri file sotto `openspec/` sono documenti markdown qualsiasi.
 */
export function claim(relative: string): Omit<OsClaim, 'path'> | undefined {
  const parts = relative.split('/');
  if (parts[0] !== 'openspec' || !relative.toLowerCase().endsWith('.md')) return undefined;

  if (parts[1] === 'specs') {
    const capability = parts.slice(2, -1).join('/');
    if (!capability || parts[parts.length - 1] !== 'spec.md') return undefined;
    return { kind: 'document', type: 'capability', role: 'gruppo', capability };
  }
  if (parts[1] !== 'changes') return undefined;
  const archived = parts[2] === 'archive';
  const folder = archived ? parts[3] : parts[2];
  const inner = parts.slice(archived ? 4 : 3);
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
