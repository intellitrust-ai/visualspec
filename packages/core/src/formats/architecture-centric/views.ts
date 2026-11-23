import type { ElementRole, ViewId, ViewOptions } from '@visualspec/protocol';
import type { DocumentContent, Element, FileClaim, ResolvedProject } from '../../model/types';
import type { FileView, ViewCatalog } from '../adapter';
import { reqId } from './ids';
import { ac, type AcClaim, type AcKind } from './types';

/**
 * Le viste che riuniscono gli elementi di tutti i file, nell'ordine in cima all'elenco dei file (Requisito 4):
 * d'insieme, dei requisiti, delle decisioni e dei piani.
 */
const COLLECTION_VIEWS: readonly ViewId[] = ['all', 'requirements', 'decisions', 'plans'];

/** Il tipo di elemento riunito da una vista di raccolta, e il suo ruolo. */
const COLLECTED: Record<string, { kind: AcKind; role: ElementRole }> = {
  requirements: { kind: 'requirement', role: 'requisito' },
  decisions: { kind: 'adr', role: 'registro' },
  plans: { kind: 'plan', role: 'cambiamento' },
};

/** Le viste del formato (model.md, sezione 5). */
export function views(project: ResolvedProject): ViewCatalog {
  const els = [...project.elements.values()].map(ac);
  const files = new Map(project.content.files.map((f) => [f.path, f as AcClaim]));

  /**
   * La vista del file di requisito `path`: `Req-N`, solo se Req-N è letto da quel file. Se Req-N è un duplicato
   * scartato (vince la sua prima forma), il file non ha una vista propria e i suoi requisiti stanno nella vista dei
   * requisiti.
   */
  const requirementFileView = (path: string): ViewId | undefined => {
    const f = files.get(path);
    if (f?.kind !== 'requirement-file') return undefined;
    const id = reqId(f.number!);
    return project.elements.get(id)?.path === path ? id : undefined;
  };

  const viewOf = (e: Element): ViewId => {
    switch (ac(e).kind) {
      case 'requirement':
        return requirementFileView(e.path) ?? 'requirements';
      case 'decision':
        return e.parent!;
      default:
        return e.id;
    }
  };

  const collections = COLLECTION_VIEWS.filter((v) => {
    const c = COLLECTED[v];
    return !c || els.some((e) => e.kind === c.kind);
  });
  const ids: ViewId[] = [...collections];
  for (const f of project.content.files) {
    const view = requirementFileView(f.path);
    if (view) ids.push(view);
  }
  for (const e of els) if (e.kind === 'adr' || e.kind === 'plan') ids.push(e.id);

  /** Gli elementi che hanno un nodo interno nella vista; `undefined` se la vista non esiste. */
  const internal = (id: ViewId, options: ViewOptions): Set<string> | undefined => {
    const set = (pred: (e: (typeof els)[number]) => boolean) =>
      new Set(els.filter(pred).map((e) => e.id));
    const collected = COLLECTED[id]?.kind;
    if (collected) {
      if (!els.some((e) => e.kind === collected)) return undefined;
      // La vista delle decisioni contiene ogni ADR con le sue decisioni, come la vista di un ADR (Requisito 4.1).
      return set((e) => e.kind === collected || (collected === 'adr' && e.kind === 'decision'));
    }
    if (id === 'all') {
      const { requirements = true, adrs = true, plans = true } = options;
      return set(
        (e) =>
          (e.kind === 'requirement' && requirements) ||
          ((e.kind === 'adr' || e.kind === 'decision') && adrs) ||
          (e.kind === 'plan' && plans),
      );
    }
    const e = project.elements.get(id);
    if (!e) return undefined;
    const kind = ac(e).kind;
    if (kind === 'adr')
      return set((x) => x.id === id || (x.kind === 'decision' && x.parent === id));
    if (kind === 'plan') return new Set([id]);
    if (kind === 'requirement') {
      // La vista di un file di requisito: esiste solo se Req-N viene da un file di `requirements/`.
      if (requirementFileView(e.path) !== id) return undefined;
      return set((x) => x.kind === 'requirement' && x.path === e.path);
    }
    return undefined;
  };

  /** Il file nell'elenco: numero, titolo e stato dei file di elementi, gli ADR di `decisions.md` (Requisito 4). */
  const file = (doc: DocumentContent | undefined, claim: FileClaim): FileView => {
    // Un elemento vale per il file solo se non è un duplicato scartato (Requisiti 21.3, 21.4, 21.7).
    const winning = (e: Element) => project.elements.get(e.id) === e;
    const elements = (doc?.elements ?? []).map(ac);
    switch (claim.kind) {
      case 'requirements':
        return els.some((e) => e.kind === 'requirement') ? { view: 'requirements' } : {};
      case 'decisions':
        return { entries: elements.filter((e) => e.kind === 'adr' && winning(e)) };
      case 'requirement-file':
      case 'adr-file':
      case 'plan-file': {
        const kind: AcKind =
          claim.kind === 'requirement-file'
            ? 'requirement'
            : claim.kind === 'adr-file'
              ? 'adr'
              : 'plan';
        const main = elements.find((e) => e.kind === kind);
        if (!main) return {};
        if (!winning(main)) return { title: main.title };
        const view = viewOf(main);
        // La vista del file: per un file di requisito, solo se il suo Req-N viene da lì.
        return {
          title: main.title,
          element: main,
          ...(kind !== 'requirement' || view === main.id ? { view } : {}),
        };
      }
      default:
        return {};
    }
  };

  return {
    ids,
    collections: new Map(collections.map((v) => [v, COLLECTED[v]?.role])),
    internal,
    viewOf,
    file,
  };
}
