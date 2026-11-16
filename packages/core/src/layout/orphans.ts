import type { ViewOptions } from '@visualspec/protocol';
import { projectView } from '../project/views';
import type { ResolvedProject } from '../resolve/types';
import { pruneView, type LayoutFile } from './layout-file';

/** Una voce orfana del layout. */
export interface Orphan {
  view: string;
  type: 'node' | 'edge' | 'view';
  key: string;
}

/** La vista con tutti gli elementi e le relazioni: citazioni, nodi esterni e relazioni in ingresso, nessun filtro. */
const EVERYTHING: ViewOptions = {
  requirements: true,
  adrs: true,
  plans: true,
  citations: true,
  external: true,
  incoming: true,
};

/**
 * Le voci orfane (ADR-001 D4): di una vista che non esiste più, oppure di un nodo o di un collegamento che non
 * compaiono nella vista con tutti gli elementi e le relazioni.
 */
export function layoutOrphans(file: LayoutFile, project: ResolvedProject): Orphan[] {
  const out: Orphan[] = [];
  for (const [view, entries] of file.views) {
    const v = projectView(project, view, EVERYTHING);
    if (!v && (entries.direction || entries.frame)) out.push({ view, type: 'view', key: 'view' });
    const nodes = new Set(v?.nodes.map((n) => n.id));
    const links = new Set(v?.links.map((l) => l.key));
    for (const key of entries.nodes.keys())
      if (!nodes.has(key)) out.push({ view, type: 'node', key });
    for (const key of entries.links.keys())
      if (!links.has(key)) out.push({ view, type: 'edge', key });
  }
  return out;
}

/** Elimina le voci orfane di tutte le viste e ne restituisce il numero. Modifica `file`. */
export function removeOrphans(file: LayoutFile, project: ResolvedProject): number {
  const orphans = layoutOrphans(file, project);
  for (const o of orphans) {
    const v = file.views.get(o.view)!;
    if (o.type === 'view') {
      delete v.direction;
      delete v.frame;
    } else (o.type === 'node' ? v.nodes : v.links).delete(o.key);
    pruneView(file, o.view);
  }
  return orphans.length;
}
