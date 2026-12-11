// The files and elements of the OpenSpec format (ADR-014): the generic model with the format's own fields, which only
// the adapter uses (ADR-015 D4).

import type {
  DocumentContent,
  Element,
  FileClaim,
  Progress,
  RawReference,
} from '../../model/types';

/** The kind of an OpenSpec document. */
export type OsType = 'capability' | 'proposal' | 'design' | 'tasks' | 'delta';

/** The folder of a change, in progress or archived (`changes/archive/YYYY-MM-DD-<name>/`). */
export interface ChangeFolder {
  /** The name of the change, without the archive date. */
  name: string;
  /** The name of the folder, with the date for an archived change. */
  folder: string;
  archived: boolean;
  /** The archive date, `YYYY-MM-DD`. */
  date?: string;
}

/** A file of the format: the kind, the capability of the spec or delta and the change that holds it. */
export interface OsClaim extends FileClaim {
  kind: 'document';
  type: OsType;
  /** The path of the capability under `specs/` (`auth/user-auth`), for a spec and for a delta. */
  capability?: string;
  change?: ChangeFolder;
}

/** The operations of a delta (ADR-014 D5). */
export type Operation = 'ADDED' | 'MODIFIED' | 'REMOVED' | 'RENAMED';

/** A requirement of a delta: the operation and the requirement it touches. */
export interface Delta {
  operation: Operation;
  /** The touched requirement; for a rename, the one with the new name. */
  target: string;
  /** For a rename, the requirement with the old name. */
  from?: string;
  /** The name of the touched requirement, as written: the old one for a rename. */
  name: string;
  /** Line (from 1) of the requirement or the rename. */
  line: number;
  /** The lines of the requirement in the delta, for an addition or a modification: for a `MODIFIED` they are the proposed text. */
  lineStart?: number;
  lineEnd?: number;
}

/** The purpose (`## Purpose`) written in a delta: the text of a capability that exists only in deltas. */
export interface Purpose {
  line: number;
  lineStart: number;
  lineEnd: number;
  text: string;
}

export interface OsDocument extends DocumentContent {
  type: OsType;
  capability?: string;
  change?: ChangeFolder;
  /** The deltas of a delta file. */
  deltas?: Delta[];
  /** The purpose of a delta file. */
  purpose?: Purpose;
  /** The checkboxes of `tasks.md`. */
  progress?: Progress;
}

/** An element of the format, with the change that holds it and the citations written in its text. */
export interface OsElement extends Element {
  change?: ChangeFolder;
  /**
   * The citations written in the element's text, with the anchors as they were written: `references` derives the
   * named requirements from them and adds the delta bonds (`link`), and is recomputed at every project reading.
   */
  citations?: RawReference[];
}

export const os = (e: Element) => e as OsElement;
