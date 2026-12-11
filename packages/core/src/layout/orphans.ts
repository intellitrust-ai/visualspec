import type { ViewOptions } from '@visualspec/protocol';
import { projectView } from '../pipeline/views';
import type { ResolvedProject } from '../model/types';
import { pruneView, type LayoutFile } from './layout-file';

/** An orphan layout entry. */
export interface Orphan {
  view: string;
  type: 'node' | 'edge' | 'view';
  key: string;
}

/** The view with all elements and relations: citations, external nodes and incoming relations, no filters. */
const EVERYTHING: ViewOptions = {
  citations: true,
  external: true,
  incoming: true,
};

/**
 * The orphan entries (ADR-001 D4): of a view that no longer exists, or of a node or link that does not appear in the
 * view with all elements and relations.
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

/** Deletes the orphan entries of all views and returns their number. Changes `file`. */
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
