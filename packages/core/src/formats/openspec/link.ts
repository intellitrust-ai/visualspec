import type { DocumentContent, Element, RawReference, RelationKind } from '../../model/types';
import type { FormatContent } from '../adapter';
import { folderKey } from './discover';
import { capabilityId, changeId } from './ids';
import { FORMAT_TYPES } from './read';
import { anchorIndex, resolveTarget } from './references';
import { os, type Operation, type OsDocument, type OsElement } from './types';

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
 * (ADR-014 D5), e riconduce le ancore dei link ai requisiti del progetto. Una rinomina punta al requisito con il nome di adesso, che diventerà il nome nuovo con
 * l'archiviazione; un requisito che non esiste è un riferimento non risolto (Requisito 9.3). Le change archiviate non
 * hanno delta (ADR-014 D4). Gli elementi letti si aggiornano qui, e ogni campo che dipende da altri documenti si
 * ricalcola da capo.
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

  // I link scritti con un'ancora indicano un requisito del progetto, o la sua capability (ADR-014 D5).
  // I link per percorso vanno al file di un altro formato, che li riconduce con `locate`: restano come sono, e solo
  // se la pipeline li ha tenuti tra i riferimenti, perché il file appartiene a un formato attivo (ADR-012 D5).
  const anchors = anchorIndex(elements.values());
  const cited = (e: Element) => {
    const kept = new Set(e.references.filter((r) => r.byPath));
    return (os(e).citations ?? []).flatMap((r) =>
      r.byPath ? (kept.has(r) ? [r] : []) : [{ ...r, target: resolveTarget(anchors, r.target) }],
    );
  };
  for (const e of elements.values()) e.references = cited(e);

  for (const { change, docs: list } of changes) {
    const archived = change.change?.archived ?? false;
    const references: RawReference[] = change.references;
    for (const d of list) {
      for (const x of d.deltas ?? []) {
        references.push({
          form: 'structure',
          target: x.operation === 'RENAMED' ? x.from! : x.target,
          subtree: false,
          line: x.line,
          path: d.path,
          relation: DELTA_RELATIONS[x.operation],
        });
      }
    }
    // Un `tasks.md` senza caselle non dà un avanzamento.
    const progress = list.find((d) => d.type === 'tasks')?.progress;
    if (progress && progress.total > 0) change.progress = progress;
    else delete change.progress;
    change.status = archived ? 'implementato' : progress?.done ? 'in corso' : 'proposto';
  }
  return { elements, warnings: [] };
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
