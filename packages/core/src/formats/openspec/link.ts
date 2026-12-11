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

/** The delta relations (ADR-014 D5): typed relations, with the names in the format's dictionary. */
export const DELTA_RELATIONS: Record<Operation, RelationKind> = {
  ADDED: { kind: 'typed', type: 'adds' },
  MODIFIED: { kind: 'typed', type: 'modifies' },
  REMOVED: { kind: 'typed', type: 'removes' },
  RENAMED: { kind: 'typed', type: 'renames' },
};

/** The types of the delta relations. */
export const DELTA_TYPES: ReadonlySet<string> = new Set(
  Object.values(DELTA_RELATIONS).map((r) => r.type),
);

/** Order of the documents: the specs, then the changes in progress, then the archived ones (ADR-014 D3). */
const rank = (d: OsDocument) => (d.type === 'capability' ? 0 : d.change?.archived ? 2 : 1);

/**
 * The bonds between the format's documents: removes duplicates (the first counts, with a warning), joins the proposal,
 * design, tasks and deltas of each change, derives their progress and status (ADR-014 D6), turns the deltas into
 * references of the change (ADR-014 D5) and into proposed texts for modified requirements, and maps link anchors to
 * the project's requirements. A rename points to the requirement with its current name, which becomes the new name
 * when the change is archived; a requirement that does not exist is an unresolved reference (Requirement 9.3).
 * Archived changes have no deltas (ADR-014 D4). The read elements are updated here, and every field that depends on
 * other documents is computed from scratch.
 */
export function link(documents: readonly DocumentContent[]): FormatContent {
  // `documents` includes plain markdown documents, which the format did not read.
  const docs = (documents as readonly OsDocument[])
    .filter((d) => d.kind === 'document')
    .sort((a, b) => rank(a) - rank(b) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const elements = new Map<string, Element>();
  const warnings: Warning[] = [];
  // The change that added each requirement read from a delta.
  const addedBy = new Map<string, string>();
  const add = (e: Element, change?: string) => {
    delete e.proposals;
    const first = elements.get(e.id);
    if (!first) {
      elements.set(e.id, e);
      if (change) addedBy.set(e.id, change);
      return;
    }
    // Two requirements with the same name in the same capability (Requirement 22.6). Capabilities and changes have one
    // document each, and a change is discarded earlier, with its whole folder. Two changes in progress that add the
    // same requirement both propose it: it is one element, without a warning (ADR-014 D3).
    if (e.type !== 'requirement') return;
    const by = addedBy.get(e.id);
    if (change && by && by !== change) return;
    warnings.push({
      kind: 'duplicate-requirement',
      params: {
        id: e.header,
        ...(first.path !== e.path ? { first: { path: first.path, line: first.line } } : {}),
      },
      path: e.path,
      line: e.line,
      element: first.id,
    });
  };

  // The change folders: for each name the first counts, that is the one in progress, then the first archive (ADR-014 D3).
  const folders = new Map<string, OsDocument[]>();
  const winner = new Map<string, string>();
  const discarded = new Map<string, OsDocument>();
  for (const d of docs) {
    if (d.type === 'capability') {
      for (const e of d.elements) {
        // The capability is the folder of its spec (ADR-012 D2).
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
      kind: 'duplicate-change',
      format: true,
      params: { name: d.change!.name, first: first.path },
      path: d.path,
      line: 1,
      element: changeId(d.change!.name),
    });
  }

  // The purpose of capabilities written in the deltas of changes in progress: that of the change creating the
  // capability counts, otherwise the first delta that has one.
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

  // The changes, with the decisions and requirements they add, in order: those in progress first.
  const changes: { change: OsElement; docs: OsDocument[] }[] = [];
  for (const list of folders.values()) {
    const change = changeElement(list);
    change.folder = changeFolder(list[0]!.path, list[0]!.change!);
    add(change);
    // A change without a proposal is read anyway (Requirement 22.6; ADR-014 D2).
    if (change.undefinedInPath) {
      warnings.push({
        kind: 'missing-proposal',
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

  // Links written with an anchor point to a project requirement, or to its capability (ADR-014 D5).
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
        // The text proposed by a `MODIFIED` is read beside the current one (Requirement 22.2).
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
    // A `tasks.md` without checkboxes gives no progress.
    const progress = list.find((d) => d.type === 'tasks')?.progress;
    if (progress && progress.total > 0) change.progress = progress;
    else delete change.progress;
    change.status = archived ? 'archived' : progress?.done ? 'in-progress' : 'proposed';
  }
  return { elements, warnings };
}

/**
 * The change of a folder: from the proposal, or, if missing, without title or text and with the folder's first
 * document to open.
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
 * A capability that exists only in the deltas of a change in progress: it is proposed, like its requirements, and its
 * text is the purpose written by the change that creates it, or by the first delta that writes one (ADR-014 D2).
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
    // The folder it will have among the specs, when the change is archived: the capability sits with the others.
    folder: `${changeAt.slice(0, changeAt.length - changesPath(d.change!).length)}specs/${d.capability!}`,
    attributes: [],
    references: [],
    status: 'proposed',
  };
}

/** The folder of a change under the format folder: `changes/<name>` or `changes/archive/<date>-<name>`. */
const changesPath = (c: ChangeFolder) => `changes/${c.archived ? 'archive/' : ''}${c.folder}`;

/** The folder of a change, relative to the project, from the path of one of its documents. */
function changeFolder(path: string, c: ChangeFolder): string {
  const segment = changesPath(c);
  const at = path.startsWith(`${segment}/`) ? 0 : path.indexOf(`/${segment}/`) + 1;
  return path.slice(0, at) + segment;
}
