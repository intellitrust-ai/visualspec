import type {
  DocumentContent,
  Element,
  RawReference,
  RelationKind,
  Warning,
} from '../../model/types';
import type { FormatContent } from '../adapter';
import { folderKey } from './discover';
import { capabilityId, changeId, shownId } from './ids';
import { anchorIndex, resolveTarget } from './references';
import {
  os,
  type ChangeFolder,
  type Operation,
  type OsDocument,
  type OsElement,
  type Purpose,
} from './types';

/** Le relazioni delle delta (ADR-014 D5): relazioni tipizzate, con i nomi nel dizionario del formato. */
export const DELTA_RELATIONS: Record<Operation, RelationKind> = {
  ADDED: { kind: 'typed', type: 'adds' },
  MODIFIED: { kind: 'typed', type: 'modifies' },
  REMOVED: { kind: 'typed', type: 'removes' },
  RENAMED: { kind: 'typed', type: 'renames' },
};

/** I tipi delle relazioni delle delta. */
export const DELTA_TYPES: ReadonlySet<string> = new Set(
  Object.values(DELTA_RELATIONS).map((r) => r.type),
);

/** Ordine dei documenti: le spec, poi le change in corso, poi quelle archiviate (ADR-014 D3). */
const rank = (d: OsDocument) => (d.type === 'capability' ? 0 : d.change?.archived ? 2 : 1);

/**
 * I legami tra i documenti del formato: toglie i duplicati (vale il primo, con un avviso), riunisce proposta, design,
 * compiti e delta di ogni change, ne ricava avanzamento e stato (ADR-014 D6), trasforma le delta in riferimenti della
 * change (ADR-014 D5) e in testi proposti per i requisiti modificati, e riconduce le ancore dei link ai requisiti del
 * progetto. Una rinomina punta al requisito con il nome di adesso, che diventerà il nome nuovo con l'archiviazione; un
 * requisito che non esiste è un riferimento non risolto (Requisito 9.3). Le change archiviate non hanno delta
 * (ADR-014 D4). Gli elementi letti si aggiornano qui, e ogni campo che dipende da altri documenti si ricalcola da capo.
 */
export function link(documents: readonly DocumentContent[]): FormatContent {
  // `documents` comprende i documenti markdown qualsiasi, che il formato non ha letto.
  const docs = (documents as readonly OsDocument[])
    .filter((d) => d.kind === 'document')
    .sort((a, b) => rank(a) - rank(b) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const elements = new Map<string, Element>();
  const warnings: Warning[] = [];
  // La change che ha aggiunto ogni requisito letto da una delta.
  const addedBy = new Map<string, string>();
  const add = (e: Element, change?: string) => {
    delete e.proposals;
    const first = elements.get(e.id);
    if (!first) {
      elements.set(e.id, e);
      if (change) addedBy.set(e.id, change);
      return;
    }
    // Due requisiti con lo stesso nome nella stessa capability (Requisito 22.6). Le capability e le change hanno un
    // solo documento ciascuna, e una change si scarta prima, con tutta la sua cartella. Due change in corso che
    // aggiungono lo stesso requisito lo propongono entrambe: è un solo elemento, senza avviso (ADR-014 D3).
    if (e.type !== 'requirement') return;
    const by = addedBy.get(e.id);
    if (change && by && by !== change) return;
    warnings.push({
      kind: 'requisito-duplicato',
      params: {
        id: e.header,
        ...(first.path !== e.path ? { first: { path: first.path, line: first.line } } : {}),
      },
      path: e.path,
      line: e.line,
      element: first.id,
    });
  };

  // Le cartelle delle change: per ogni nome vale la prima, cioè quella in corso, poi il primo archivio (ADR-014 D3).
  const folders = new Map<string, OsDocument[]>();
  const winner = new Map<string, string>();
  const discarded = new Map<string, OsDocument>();
  for (const d of docs) {
    if (d.type === 'capability') {
      for (const e of d.elements) {
        // La capability è la cartella della sua spec (ADR-012 D2).
        if (e.type === 'capability') e.folder = d.path.slice(0, d.path.lastIndexOf('/'));
        add(e);
      }
      continue;
    }
    const key = folderKey(d.change!);
    if (!winner.has(d.change!.name)) winner.set(d.change!.name, key);
    if (winner.get(d.change!.name) !== key) {
      if (!discarded.has(key)) discarded.set(key, d);
      continue;
    }
    const list = folders.get(key) ?? [];
    list.push(d);
    folders.set(key, list);
  }
  for (const d of discarded.values()) {
    const kept = folders.get(winner.get(d.change!.name)!)!;
    const first = kept.find((k) => k.type === 'proposal') ?? kept[0]!;
    warnings.push({
      kind: 'cambiamento-duplicato',
      format: true,
      params: { name: d.change!.name, first: first.path },
      path: d.path,
      line: 1,
      element: changeId(d.change!.name),
    });
  }

  // Lo scopo delle capability scritto nelle delta delle change in corso: vale quello della change che crea la
  // capability, altrimenti la prima delta che lo ha.
  const purposes = new Map<string, { doc: OsDocument; purpose: Purpose }>();
  for (const list of folders.values()) {
    for (const d of list) {
      const id = d.purpose && capabilityId(d.capability!);
      if (id && !purposes.has(id)) purposes.set(id, { doc: d, purpose: d.purpose! });
    }
  }
  const purposeOf = (list: OsDocument[], capability: string) => {
    const own = list.find((d) => d.purpose && capabilityId(d.capability!) === capability);
    return own ? { doc: own, purpose: own.purpose! } : purposes.get(capability);
  };

  // Le change, con le decisioni e i requisiti che aggiungono, nell'ordine: prima quelle in corso.
  const changes: { change: OsElement; docs: OsDocument[] }[] = [];
  for (const list of folders.values()) {
    const change = changeElement(list);
    change.folder = changeFolder(list[0]!.path, list[0]!.change!);
    add(change);
    // Una change senza proposta si legge comunque (Requisito 22.6; ADR-014 D2).
    if (change.undefinedInPath) {
      warnings.push({
        kind: 'proposta-mancante',
        format: true,
        params: { name: list[0]!.change!.name },
        path: change.path,
        line: 1,
        element: change.id,
      });
    }
    changes.push({ change, docs: list });
    for (const d of list) {
      for (const e of d.elements) {
        if (e.type === 'requirement' && !elements.has(e.parent!)) {
          add(newCapability(d, purposeOf(list, e.parent!), change.folder!));
        }
        add(e, d.type === 'delta' ? d.change!.name : undefined);
      }
    }
  }

  // I link scritti con un'ancora indicano un requisito del progetto, o la sua capability (ADR-014 D5).
  const anchors = anchorIndex(elements.values());
  const cited = (e: Element) => {
    return (os(e).citations ?? []).flatMap((r): RawReference[] => {
      const target = resolveTarget(anchors, r.target);
      return [{ ...r, target, ...(elements.has(target) ? {} : { label: shownId(target) }) }];
    });
  };
  for (const e of elements.values()) e.references = cited(e);

  for (const { change, docs: list } of changes) {
    const archived = change.change?.archived ?? false;
    const references: RawReference[] = change.references;
    for (const d of list) {
      for (const x of d.deltas ?? []) {
        const target = x.operation === 'RENAMED' ? x.from! : x.target;
        references.push({
          form: 'structure',
          target,
          subtree: false,
          line: x.line,
          path: d.path,
          relation: DELTA_RELATIONS[x.operation],
          label: x.name,
        });
        // Il testo proposto da un `MODIFIED` si legge accanto a quello corrente (Requisito 22.2).
        const modified = x.operation === 'MODIFIED' ? elements.get(target) : undefined;
        if (modified && x.lineStart !== undefined && x.lineEnd !== undefined) {
          (modified.proposals ??= []).push({
            from: change.id,
            path: d.path,
            line: x.line,
            lineStart: x.lineStart,
            lineEnd: x.lineEnd,
          });
        }
      }
    }
    // Un `tasks.md` senza caselle non dà un avanzamento.
    const progress = list.find((d) => d.type === 'tasks')?.progress;
    if (progress && progress.total > 0) change.progress = progress;
    else delete change.progress;
    change.status = archived ? 'archived' : progress?.done ? 'in-progress' : 'proposed';
  }
  return { elements, warnings };
}

/**
 * La change di una cartella: dalla proposta, oppure, se manca, senza titolo né testo e con il primo documento della
 * cartella da aprire.
 */
function changeElement(list: OsDocument[]): OsElement {
  const proposal = list.find((d) => d.type === 'proposal')?.elements[0] as OsElement | undefined;
  if (proposal) return proposal;
  const d = list[0]!;
  const change = d.change!;
  return {
    id: changeId(change.name),
    type: 'change',
    header: change.name,
    title: '',
    path: d.path,
    line: 1,
    lineStart: 0,
    lineEnd: 0,
    text: '',
    undefinedInPath: true,
    attributes: [],
    references: [],
    change,
    ...(change.date ? { date: change.date } : {}),
  };
}

/**
 * Una capability che esiste solo nelle delta di una change in corso: è proposta, come i suoi requisiti, e ha come
 * testo lo scopo scritto dalla change che la crea, o dalla prima delta che lo scrive (ADR-014 D2).
 */
function newCapability(
  d: OsDocument,
  written: { doc: OsDocument; purpose: Purpose } | undefined,
  changeAt: string,
): OsElement {
  const at = written
    ? {
        path: written.doc.path,
        line: written.purpose.line,
        lineStart: written.purpose.lineStart,
        lineEnd: written.purpose.lineEnd,
        text: written.purpose.text,
      }
    : { path: d.path, line: 1, lineStart: 0, lineEnd: 0, text: '' };
  return {
    id: capabilityId(d.capability!),
    type: 'capability',
    header: d.capability!,
    title: '',
    ...at,
    // La cartella che avrà tra le specifiche, quando la change sarà archiviata: la capability sta con le altre.
    folder: `${changeAt.slice(0, changeAt.length - changesPath(d.change!).length)}specs/${d.capability!}`,
    attributes: [],
    references: [],
    status: 'proposed',
  };
}

/** La cartella di una change sotto la cartella del formato: `changes/<nome>` o `changes/archive/<data>-<nome>`. */
const changesPath = (c: ChangeFolder) => `changes/${c.archived ? 'archive/' : ''}${c.folder}`;

/** La cartella di una change, relativa al progetto, dal percorso di un suo documento. */
function changeFolder(path: string, c: ChangeFolder): string {
  const segment = changesPath(c);
  const at = path.startsWith(`${segment}/`) ? 0 : path.indexOf(`/${segment}/`) + 1;
  return path.slice(0, at) + segment;
}
