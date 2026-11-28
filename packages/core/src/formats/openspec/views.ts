import type { ViewId } from '@visualspec/protocol';
import type { DocumentContent, Element, FileClaim, ResolvedProject } from '../../model/types';
import type { Collection, FileView, Representative, ViewCatalog } from '../adapter';
import { folderKey } from './discover';
import { capabilityId, changeId, deltaViewId } from './ids';
import { DELTA_TYPES } from './link';
import { os, type OsClaim } from './types';

/**
 * Le viste di raccolta (ADR-014 D7), nell'ordine in cima all'elenco dei file, con i tipi dei loro elementi: il primo
 * ne dà l'icona, e la vista c'è se il progetto ha elementi di quel tipo.
 */
const COLLECTED: Record<string, Collection> = {
  capabilities: {
    label: { it: 'Capability', en: 'Capabilities' },
    types: ['capability', 'requirement'],
  },
  changes: { label: { it: 'Change', en: 'Changes' }, types: ['change', 'design-decision'] },
};

/** Le viste del formato (ADR-014 D7). */
export function views(project: ResolvedProject): ViewCatalog {
  const els = [...project.elements.values()];
  const has = (types: readonly string[]) => els.some((e) => types.includes(e.type));
  const set = (pred: (e: Element) => boolean) => new Set(els.filter(pred).map((e) => e.id));

  /** Un requisito e una decisione si aprono nella vista del loro contenitore. */
  const viewOf = (e: Element): ViewId =>
    (e.type === 'requirement' || e.type === 'design-decision') && e.parent ? e.parent : e.id;

  const collections = Object.keys(COLLECTED).filter((v) => has(COLLECTED[v]!.types.slice(0, 1)));
  const deltas = deltaViews(project);
  const deltasOf = (change: string) => [...deltas.values()].filter((d) => d.change === change);
  const ids: ViewId[] = [
    ...collections,
    ...els.filter((e) => e.type === 'capability').map((e) => e.id),
    ...els
      .filter((e) => e.type === 'change')
      .flatMap((e) => [e.id, ...deltasOf(e.id).map((d) => d.id)]),
  ];

  const internal = (id: ViewId): Set<string> | undefined => {
    const types = COLLECTED[id]?.types;
    if (types) return has(types.slice(0, 1)) ? set((e) => types.includes(e.type)) : undefined;
    const delta = deltas.get(id);
    if (delta) return new Set(delta.internal);
    const e = project.elements.get(id);
    if (!e || (e.type !== 'capability' && e.type !== 'change')) return undefined;
    return set((x) => x.id === id || x.parent === id);
  };

  /**
   * Nelle viste delle change e delle delta un requisito esterno è rappresentato dalla sua capability (ADR-014 D7),
   * che, per una sola change, apre la vista della sua delta.
   */
  const represent = (view: ViewId, e: Element): Representative | undefined => {
    if (e.type !== 'requirement' || !e.parent || project.elements.get(e.id) !== e) return undefined;
    if (view === 'changes') return { node: e.parent };
    const change = deltas.get(view)?.change ?? view;
    if (project.elements.get(change)?.type !== 'change') return undefined;
    const delta = deltasOf(change).find((d) => d.capability === e.parent);
    return { node: e.parent, ...(delta ? { view: delta.id } : {}) };
  };

  /**
   * Il file nell'elenco: la spec con la sua capability, la proposta con la sua change, una delta letta con la sua
   * vista, gli altri con la change.
   */
  const file = (doc: DocumentContent | undefined, claim: FileClaim): FileView => {
    const c = claim as OsClaim;
    if (c.kind !== 'document') return {};
    const delta = [...deltas.values()].find((d) => d.path === c.path);
    if (delta) return { view: delta.id, type: 'change' };
    const winning = (e: Element | undefined) => !!e && project.elements.get(e.id) === e;
    if (c.type === 'capability' || c.type === 'proposal') {
      const main = doc?.elements[0];
      return winning(main) ? { element: main!, view: main!.id } : {};
    }
    const change = project.elements.get(changeId(c.change!.name));
    const own = change && os(change).change;
    const same = !!own && folderKey(own) === folderKey(c.change!);
    return same ? { view: change.id, type: 'change' } : { type: 'change' };
  };

  return {
    ids,
    collections: new Map(collections.map((v) => [v, COLLECTED[v]!])),
    internal,
    viewOf,
    represent,
    file,
  };
}

/**
 * La vista di una delta (ADR-014 D7): la change, interna come l'ADR nella vista di un ADR perché la delta è un suo
 * file, la capability e i requisiti che la delta tocca.
 */
interface DeltaView {
  id: ViewId;
  /** Il file della delta. */
  path: string;
  change: string;
  capability: string;
  internal: string[];
}

/**
 * Le viste delle delta delle change in corso, con i loro elementi: i requisiti toccati sono le destinazioni delle
 * relazioni nate nel file della delta (le delta delle change archiviate non si leggono, ADR-014 D5).
 */
function deltaViews(project: ResolvedProject): Map<ViewId, DeltaView> {
  const touched = new Map<string, string[]>();
  for (const r of project.relations) {
    if (!DELTA_TYPES.has(r.type)) continue;
    for (const s of r.sources) {
      const list = touched.get(s.path) ?? [];
      if (!list.includes(r.to)) list.push(r.to);
      touched.set(s.path, list);
    }
  }
  const out = new Map<ViewId, DeltaView>();
  for (const f of project.content.files) {
    const c = f as OsClaim;
    if (c.kind !== 'document' || c.type !== 'delta' || !c.change || c.change.archived) continue;
    if (!c.capability) continue;
    const change = project.elements.get(changeId(c.change.name));
    const own = change && os(change).change;
    if (!own || folderKey(own) !== folderKey(c.change)) continue;
    const capability = capabilityId(c.capability);
    const requirements = [
      ...(project.elements.has(capability) ? [capability] : []),
      ...(touched.get(c.path) ?? []).filter((id) => project.elements.has(id)),
    ];
    if (!requirements.length) continue;
    const internal = [change.id, ...requirements];
    const id = deltaViewId(c.change.name, c.capability);
    out.set(id, { id, path: c.path, change: change.id, capability, internal });
  }
  return out;
}
