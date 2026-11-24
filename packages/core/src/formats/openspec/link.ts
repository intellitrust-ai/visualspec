import type { DocumentContent, Element, RawReference, RelationKind } from '../../model/types';
import type { FormatContent } from '../adapter';
import { folderKey } from './discover';
import { capabilityId, changeId } from './ids';
import { FORMAT_TYPES } from './read';
import type { Delta, Operation, OsDocument, OsElement } from './types';

/** Le relazioni delle delta (ADR-014 D5), di ruolo `modifica`. */
export const DELTA_RELATIONS: Record<Operation, RelationKind> = {
  ADDED: { type: 'aggiunge', label: 'aggiunge', role: 'modifica' },
  MODIFIED: { type: 'modifica', label: 'modifica', role: 'modifica' },
  REMOVED: { type: 'rimuove', label: 'rimuove', role: 'modifica' },
  RENAMED: { type: 'rinomina', label: 'rinomina', role: 'modifica' },
};

/** Ordine dei documenti: le spec, poi le change in corso, poi quelle archiviate (ADR-014 D3). */
const rank = (d: OsDocument) => (d.type === 'capability' ? 0 : d.change?.archived ? 2 : 1);

/**
 * I legami tra i documenti del formato: toglie i duplicati (vale il primo), riunisce proposta, design, compiti e delta
 * di ogni change, ne ricava avanzamento e stato (ADR-014 D6) e trasforma le delta in riferimenti della change
 * (ADR-014 D5). Gli elementi letti si aggiornano qui, e ogni campo che dipende da altri documenti si ricalcola da capo.
 */
export function link(documents: readonly DocumentContent[]): FormatContent {
  // `documents` comprende i documenti markdown qualsiasi, che il formato non ha letto.
  const docs = (documents as readonly OsDocument[])
    .filter((d) => d.kind === 'document')
    .sort((a, b) => rank(a) - rank(b) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const elements = new Map<string, Element>();
  const add = (e: Element) => {
    if (!elements.has(e.id)) elements.set(e.id, e);
  };

  // Le cartelle delle change: per ogni nome vale la prima, cioè quella in corso (ADR-014 D3).
  const folders = new Map<string, OsDocument[]>();
  const winner = new Map<string, string>();
  for (const d of docs) {
    if (d.type === 'capability') {
      d.elements.forEach(add);
      continue;
    }
    const key = folderKey(d.change!);
    if (!winner.has(d.change!.name)) winner.set(d.change!.name, key);
    if (winner.get(d.change!.name) !== key) continue;
    const list = folders.get(key) ?? [];
    list.push(d);
    folders.set(key, list);
  }

  // Le change, con le decisioni e i requisiti che aggiungono, nell'ordine: prima quelle in corso.
  const changes: { change: OsElement; docs: OsDocument[] }[] = [];
  for (const list of folders.values()) {
    const change = changeElement(list);
    add(change);
    changes.push({ change, docs: list });
    for (const d of list) {
      for (const e of d.elements) {
        if (e.role === 'requisito' && !elements.has(e.parent!)) add(newCapability(e, d));
        add(e);
      }
    }
  }

  // Le rinomine delle change archiviate, in ordine di data (ADR-014 D4): il nome di prima porta al nome nuovo.
  const renamed = new Map<string, string>();
  for (const { change, docs: list } of changes) {
    if (!change.change?.archived) continue;
    for (const d of list) for (const x of d.deltas ?? []) if (x.from) renamed.set(x.from, x.target);
  }
  /** Il requisito che oggi porta il nome scritto in una change archiviata, se esiste ancora. */
  const current = (id: string): string | undefined => {
    const seen = new Set<string>();
    let at = id;
    while (!elements.has(at) && renamed.has(at) && !seen.has(at)) {
      seen.add(at);
      at = renamed.get(at)!;
    }
    return elements.has(at) ? at : undefined;
  };

  for (const { change, docs: list } of changes) {
    const archived = change.change?.archived ?? false;
    const references: RawReference[] = [...(change.citations ?? [])];
    for (const d of list) {
      for (const x of d.deltas ?? []) {
        const target = archived ? archivedTarget(x, current) : pendingTarget(x);
        if (target === undefined) continue;
        references.push({
          form: 'structure',
          target,
          subtree: false,
          line: x.line,
          path: d.path,
          relation: DELTA_RELATIONS[x.operation],
        });
      }
    }
    change.references = references;
    const progress = list.find((d) => d.type === 'tasks')?.progress;
    if (progress) change.progress = progress;
    else delete change.progress;
    change.status = archived ? 'implementato' : progress?.done ? 'in corso' : 'proposto';
  }
  return { elements, warnings: [] };
}

/**
 * Il requisito toccato da una change in corso: per una rinomina quello con il nome di adesso, che diventerà il nome
 * nuovo con l'archiviazione. Se non esiste, il riferimento non è risolto (Requisito 9.3).
 */
const pendingTarget = (x: Delta): string => (x.operation === 'RENAMED' ? x.from! : x.target);

/**
 * Il requisito toccato da una change archiviata, con il nome che ha oggi. Un requisito rimosso, o rimosso più tardi,
 * non c'è più: la delta archiviata è storia, e non è un riferimento non risolto.
 */
function archivedTarget(x: Delta, current: (id: string) => string | undefined) {
  return x.operation === 'REMOVED' ? undefined : current(x.target);
}

/** La change di una cartella: dalla proposta, oppure dal primo documento se la proposta manca. */
function changeElement(list: OsDocument[]): OsElement {
  const proposal = list.find((d) => d.type === 'proposal')?.elements[0] as OsElement | undefined;
  if (proposal) return proposal;
  const d = list[0]!;
  const change = d.change!;
  return {
    id: changeId(change.name),
    role: 'cambiamento',
    formatType: FORMAT_TYPES.change,
    header: change.name,
    title: '',
    path: d.path,
    line: 1,
    lineStart: 0,
    lineEnd: 0,
    text: '',
    attributes: [],
    references: [],
    change,
    ...(change.date ? { date: change.date } : {}),
  };
}

/** Una capability che esiste solo nelle delta di una change in corso: è proposta, come i suoi requisiti. */
function newCapability(requirement: Element, d: OsDocument): OsElement {
  return {
    id: capabilityId(d.capability!),
    role: 'gruppo',
    formatType: FORMAT_TYPES.capability,
    header: d.capability!,
    title: '',
    path: requirement.path,
    line: 1,
    lineStart: 0,
    lineEnd: 0,
    text: '',
    attributes: [],
    references: [],
    status: 'proposto',
  };
}
