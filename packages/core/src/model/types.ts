// The model (ADR-015 D3; model.md, sections 2-4): the content of a document and of the project (elements, attributes,
// raw references and warnings), the relations and the resolved project.
// Line convention: `line` is from 1 (as an editor shows it), `lineStart`/`lineEnd` are from 0 with the end excluded
// (like markdown-it's `map`).

import type { FormatId, Progress, RelationKindName, Warning } from '@visualspec/protocol';

export type { Progress };

/**
 * The kind of a file: the one the format claiming it gives it (`requirement-file`, `adr-file`, ...; ADR-015 D4), or,
 * for other files, any markdown document, a diagram or the layout file.
 */
export type FileKind = string;

/**
 * A project file and the document kind it is read as: claimed by a format (ADR-015 D4), or any markdown document or a
 * diagram. A format can add its own fields, like the number taken from the file name.
 */
export interface FileClaim {
  /** Path relative to the project folder, with `/`. */
  path: string;
  kind: FileKind;
  /** The format claiming it; absent for any markdown document or a diagram. */
  format?: FormatId;
}

/**
 * A reference as it appears in the document, not yet resolved (model.md, section 4): a link, an identifier in the
 * text, or a bond given by the documents' structure (`structure`), like an OpenSpec delta.
 */
export interface RawReference {
  form: 'link' | 'text' | 'structure';
  /** Identifier of the target, as the format gives it: `Req-1.2`, `ADR-001`, `ADR-001/D2`, `PLAN-1`. */
  target: string;
  /** The element and all those it contains, at any depth (`Req-N.*`, format-archcentric.md, section 6.3). */
  subtree: boolean;
  line: number;
  /**
   * The file it is written in, if not the element's: a bond the format derives from another document (the delta of an
   * OpenSpec change is a reference of the change, ADR-014 D5).
   */
  path?: string;
  /** The relation, for a reference that is neither in an attribute nor a citation (ADR-014 D5). */
  relation?: RelationKind;
  /**
   * How the target is shown, when the identifier is synthetic and not shown (ADR-015 D4): the name of an OpenSpec
   * requirement. The warning and the detail of an unresolved reference use it.
   */
  label?: string;
}

export interface Attribute {
  /** Name as written, without the colon. */
  name: string;
  /** Value as written, with the continuation lines joined by a space. */
  value: string;
  line: number;
  references: RawReference[];
}

export type { Warning, WarningKind } from '@visualspec/protocol';

/** A named section of an element, like those of an ADR (format-archcentric.md, section 4.3). */
export interface Section {
  /** The kind of the section in its format (e.g. `context`, `decisions`). */
  type: string;
  title: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

/**
 * An element (model.md, section 3): what becomes a node. A format can add its own fields, which the generic part does
 * not use (ADR-015 D4).
 */
export interface Element {
  /** Identifier, unique in the project: it is also the node's key in the layout. */
  id: string;
  /** The type, one of the format description's (ADR-012 D3). */
  type: string;
  /** Header of the node (Requirement 3.1). */
  header: string;
  /** Title in plain text, without number or separator. */
  title: string;
  /** Start of the text, for elements without a title (like a decision written as free text). */
  summary?: string;
  path: string;
  line: number;
  lineStart: number;
  lineEnd: number;
  /** Markdown text of the element, without the heading (for an ADR it includes its decisions). */
  text: string;
  attributes: Attribute[];
  /** References written in the element's text: citations (format-archcentric.md, section 6.2). */
  references: RawReference[];
  /** The written status, one of the description's; the effective one comes from resolution (`statusOf`). */
  status?: string;
  /** The recognised values of the description's attributes, by attribute (the priority: `priority: 'high'`). */
  values?: Record<string, string>;
  date?: string;
  /** Progress of a change (ADR-012 D2). */
  progress?: Progress;
  /** The container: a requirement's parent, a decision's record. */
  parent?: string;
  /**
   * The folder the element is, relative to the project, if it is a folder (OpenSpec's capability and change,
   * ADR-012 D2): folder and element are a single container, and the folder opens the element's view.
   */
  folder?: string;
  /**
   * No document defines the element: `path` is only a document of its folder to open (an OpenSpec change without a
   * proposal). That document does not count as its own, and has the view it would have anyway.
   */
  undefinedInPath?: true;
  /** The element's sections, in document order, if the format has them. */
  sections?: Section[];
  /** The texts that changes in progress propose for the element (ADR-015 D4; an OpenSpec `MODIFIED`). */
  proposals?: Proposal[];
}

/** The document that defines an element; `undefined` if there is none. */
export const definedIn = (e: Element): string | undefined =>
  e.undefinedInPath ? undefined : e.path;

/** The text a change proposes for an element: the change and the lines of the file where it is written. */
export interface Proposal {
  /** The change that proposes it. */
  from: string;
  path: string;
  line: number;
  lineStart: number;
  lineEnd: number;
}

/** The content of a document (ADR-006 D3): its elements and the warnings of its reading. */
export interface DocumentContent {
  path: string;
  kind: FileKind;
  /** Title of the document: the level-1 heading, or the file's own (`requirements.md`, `decisions.md`). */
  title?: string;
  elements: Element[];
  warnings: Warning[];
  /**
   * The format does not read the document's content (the delta of an archived OpenSpec change): it adds nothing to
   * the graph and opens only as text, without a graph view for the Graph / Document switch (ADR-012 D5).
   */
  textOnly?: true;
}

/** The content of the project: the documents and their elements, without duplicates. */
export interface ProjectContent {
  /** Spec folder, relative to the project: `spec` or `''` (format-archcentric.md, section 1). */
  specRoot: string;
  /**
   * The project's format and the folder of its documents, relative to the project (ADR-012 D4); absent if the project
   * waits for the user to choose the format.
   */
  format?: { id: FormatId; root: string };
  files: FileClaim[];
  documents: DocumentContent[];
  /** Project elements without duplicates: for each identifier the first found counts (Requirements 21.3, 21.4, 21.7). */
  elements: Map<string, Element>;
  warnings: Warning[];
}

/** The kind and type of a relation (ADR-012 D2). */
export interface RelationKind {
  kind: RelationKindName;
  /** Normalised type, without spaces (model.md, section 5): a type of the description, `citation`, `containment`. */
  type: string;
  /** The written name, for a type the format does not recognise: the author's text (ADR-012 D3). */
  label?: string;
}

/** Citations: references in the text, or in attributes that are not relation attributes. */
export const CITATION_KIND: RelationKind = { kind: 'citation', type: 'citation' };

/** Containment: an element and its container (`parent`). */
export const CONTAINMENT_KIND: RelationKind = { kind: 'containment', type: 'containment' };

/**
 * The relation types that have a meaning for the application: those of the formats, citations and containment
 * (ADR-013 D2, ADR-014 D5). The name of an attribute the format does not recognise must not produce one, otherwise its
 * relation would be confused with those of that type (in the filter, in the layout keys).
 */
export const RESERVED_RELATION_TYPES: ReadonlySet<string> = new Set([
  'related',
  'depends-on',
  'satisfies',
  'implements',
  'derives-from',
  'refines',
  'supersedes',
  'superseded-by',
  'citation',
  'containment',
  'adds',
  'modifies',
  'removes',
  'renames',
]);

/** The point of a document a relation comes from (model.md, section 4). */
export interface RelationSource {
  path: string;
  line: number;
  form: RawReference['form'];
  /** Name of the relation attribute, as written; absent for citations. */
  attribute?: string;
  /** For relations coming from `Req-N.*`: the identifier of `Req-N` (format-archcentric.md, section 6.3). */
  subtree?: string;
}

/**
 * An oriented bond between two elements, derived from one or more resolved references with the same source, target
 * and type (model.md, section 4).
 */
export interface Relation extends RelationKind {
  from: string;
  to: string;
  sources: RelationSource[];
}

/** A reference whose target does not exist (Requirement 9.3). */
export interface UnresolvedReference {
  /** Element that holds the reference. */
  from: string;
  /** Written target, normalised; `Req-N.*` for a subtree. */
  target: string;
  path: string;
  line: number;
  attribute?: string;
}

/** The resolved project: the elements read, the relations between them and the unresolved references. */
export interface ResolvedProject {
  content: ProjectContent;
  elements: Map<string, Element>;
  relations: Relation[];
  /** Relations by source element and by target element. */
  outgoing: Map<string, Relation[]>;
  incoming: Map<string, Relation[]>;
  unresolved: UnresolvedReference[];
  /** The elements directly contained in each element (`parent`), in reading order. */
  children: Map<string, string[]>;
  /**
   * The effective statuses the format's rules give some elements, instead of the written one (an ADR superseded by
   * another, model.md, section 3). An element's status is `statusOf`.
   */
  statuses: Map<string, string>;
  /** All the warnings: those of reading and those of resolution. */
  warnings: Warning[];
}

/** The effective status of an element: the one the format's rules give it, otherwise the written one. */
export const statusOf = (project: ResolvedProject, e: Element): string | undefined =>
  project.statuses.get(e.id) ?? e.status;
