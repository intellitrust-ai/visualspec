import type { ElementRole, ViewId } from '@visualspec/protocol';
import type { DocumentContent, Element, FileClaim, ResolvedProject } from '../../model/types';
import type { Collection, FileView, ViewCatalog } from '../adapter';
import { folderKey } from './discover';
import { changeId } from './ids';
import { os, type OsClaim } from './types';

/**
 * Le viste di raccolta (ADR-014 D7), nell'ordine in cima all'elenco dei file, con i ruoli dei loro elementi: il primo
 * ne dà l'icona, e la vista c'è se il progetto ha elementi di quel ruolo.
 */
const COLLECTED: Record<string, Collection> = {
  capabilities: { label: { it: 'Capability', en: 'Capabilities' }, roles: ['gruppo', 'requisito'] },
  changes: { label: { it: 'Change', en: 'Changes' }, roles: ['cambiamento', 'decisione'] },
};

/** Le viste del formato (ADR-014 D7). */
export function views(project: ResolvedProject): ViewCatalog {
  const els = [...project.elements.values()];
  const has = (roles: readonly ElementRole[]) => els.some((e) => roles.includes(e.role));
  const set = (pred: (e: Element) => boolean) => new Set(els.filter(pred).map((e) => e.id));

  /** Un requisito e una decisione si aprono nella vista del loro contenitore. */
  const viewOf = (e: Element): ViewId =>
    (e.role === 'requisito' || e.role === 'decisione') && e.parent ? e.parent : e.id;

  const collections = Object.keys(COLLECTED).filter((v) => has(COLLECTED[v]!.roles.slice(0, 1)));
  const ids: ViewId[] = [
    ...collections,
    ...els.filter((e) => e.role === 'gruppo').map((e) => e.id),
    ...els.filter((e) => e.role === 'cambiamento').map((e) => e.id),
  ];

  const internal = (id: ViewId): Set<string> | undefined => {
    const roles = COLLECTED[id]?.roles;
    if (roles) return has(roles.slice(0, 1)) ? set((e) => roles.includes(e.role)) : undefined;
    const e = project.elements.get(id);
    if (!e || (e.role !== 'gruppo' && e.role !== 'cambiamento')) return undefined;
    return set((x) => x.id === id || x.parent === id);
  };

  /** Il file nell'elenco: la spec con la sua capability, la proposta con la sua change, gli altri con la change. */
  const file = (doc: DocumentContent | undefined, claim: FileClaim): FileView => {
    const c = claim as OsClaim;
    if (c.kind !== 'document') return {};
    const winning = (e: Element | undefined) => !!e && project.elements.get(e.id) === e;
    if (c.type === 'capability' || c.type === 'proposal') {
      const main = doc?.elements[0];
      return winning(main) ? { element: main!, view: main!.id } : {};
    }
    const change = project.elements.get(changeId(c.change!.name));
    const own = change && os(change).change;
    const same = !!own && folderKey(own) === folderKey(c.change!);
    return same ? { view: change.id } : {};
  };

  return {
    ids,
    collections: new Map(collections.map((v) => [v, COLLECTED[v]!])),
    internal,
    viewOf,
    file,
  };
}
