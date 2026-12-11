// Contract between server and client (ADR-006 D2). This module holds types only (ADR-010 D2).

/** Response of `GET /api/health`. */
export interface HealthResponse {
  name: 'visualspec';
  version: string;
}

/** A diagram block of a document, as the document view receives it (ADR-004 D5). */
export interface DiagramBlock {
  /** Index of the block in the document, from 0. */
  index: number;
  /** Mermaid text of the block. */
  code: string;
}

/**
 * A diagram to edit (ADR-004 D3): a `.mermaid` file, or the block `block` of a markdown document.
 * Response of `GET /api/diagram?path=...[&block=N]`, and of `PUT /api/diagram` after the write.
 */
export interface DiagramSource {
  /** Path of the file, relative to the project folder. */
  path: string;
  /** Index of the block in the document, from 0; absent for a diagram file. */
  block?: number;
  /** The Mermaid text, as it is now on disk. */
  text: string;
}

/**
 * Body of `PUT /api/diagram`: writes a diagram. The server rereads the file and writes only if the diagram still has
 * the text `base`, the one it had when it was opened or after the last write; the rest of the document stays
 * identical byte for byte (ADR-004 D3). Otherwise it answers 409 with a `DiagramConflict`.
 */
export interface DiagramWrite {
  path: string;
  block?: number;
  base: string;
  text: string;
}

/**
 * Why a diagram was not written (409 response of `PUT /api/diagram`, in the `error` field): the diagram changed on
 * disk, the block can no longer be found, or the new text would close the block before its end.
 */
export type DiagramConflict = 'diagram-changed' | 'diagram-missing' | 'diagram-invalid';

/**
 * Body of `POST /api/diagram`: creates an empty diagram file (Requirement 15). `path` is relative to the project
 * folder, inside the spec folder, with the `.mermaid` extension; the file must not exist.
 */
export interface CreateDiagramRequest {
  path: string;
}

// ---------- Elements and views (model.md, sections 3 and 5; ADR-006 D2)

/** The interface languages (Requirement 18). */
export type Language = 'it' | 'en';

/**
 * The accents, the closed palette from which the format description picks the colour of an element type, a relation
 * type or an attribute value (ADR-012 D3). The client has the values in both themes (Requirement 19).
 */
export type Accent =
  | 'blue'
  | 'violet'
  | 'purple'
  | 'brown'
  | 'tan'
  | 'green'
  | 'teal'
  | 'orange'
  | 'olive'
  | 'amber'
  | 'gray'
  | 'red'
  | 'steel';

/**
 * The stroke of a relation type, from a closed set (ADR-012 D3); without one, solid. Citations and containment have
 * their own.
 */
export type Stroke = 'dashed' | 'short-dashed' | 'dash-dot';

/**
 * The tone of a status (ADR-012 D3): it decides its colour and whether the node looks faded (`rejected`,
 * `deprecated`, `superseded`). The status name belongs to the format.
 */
export type Tone =
  'proposed' | 'accepted' | 'in-progress' | 'done' | 'rejected' | 'deprecated' | 'superseded';

/** The bond between an element and its container (ADR-012 D2). */
export type Bond = 'autonomous' | 'part';

/** An element type of the format (ADR-012 D3). */
export interface TypeDescription {
  id: string;
  label: string;
  /** The plural name, for the number of a container's parts and for the filters. */
  plural: string;
  /** The types an element of this type can contain, with their bond. */
  contains?: { type: string; bond: Bond }[];
  /**
   * The types of the external elements that, in the views where an element of this type is internal, are shown on
   * their container (ADR-012 D5): in the views where a change is internal, the requirements it touches are on the
   * capability.
   */
  gathers?: string[];
  accent: Accent;
}

/** A typed relation type of the format. */
export interface RelationTypeDescription {
  id: string;
  label: string;
  accent: Accent;
  stroke?: Stroke;
}

/** A status value of the format. */
export interface StatusDescription {
  id: string;
  label: string;
  tone: Tone;
}

/** An attribute the format recognises, with its values (the priority of an architecture-centric requirement). */
export interface AttributeDescription {
  id: string;
  label: string;
  /** The element types that have it. */
  types: string[];
  /** Its values can be filtered on (Requirement 11). */
  filter: boolean;
  /** The node shows it, as a coloured chip (Requirement 3.1). */
  node: boolean;
  values: {
    id: string;
    label: string;
    /** How it is shown in the node, if different from `label` (`high priority`). */
    short?: string;
    accent?: Accent;
  }[];
}

/**
 * The format description (ADR-012 D3), in the requested language: everything the client knows about a format.
 * Elements, relations and warnings carry identifiers that the description explains.
 */
export interface FormatDescription {
  /** The format name, the same in every language. */
  name: string;
  types: TypeDescription[];
  /** The typed relation types the format recognises, in the order they are listed. */
  relationTypes: RelationTypeDescription[];
  /** The accent of a relation type the format does not recognise, with the written name as label. */
  otherRelation: { accent: Accent; stroke?: Stroke };
  statuses: StatusDescription[];
  attributes: AttributeDescription[];
  /**
   * The texts of the format's own warnings, by warning kind, with the parameters as `{name}`; a text may depend on the
   * value of a parameter (`by`). Generic warnings have their text in the client's dictionary.
   */
  warnings: Record<string, WarningText>;
}

/** The text of a format warning: a single one, or one per value of the `by` parameter. */
export type WarningText = string | { by: string; texts: Record<string, string> };

/** Progress of a change: tasks done out of those planned, shown as `n/m` (ADR-012 D2). */
export interface Progress {
  done: number;
  total: number;
}

/** The kind of a relation (ADR-012 D2). */
export type RelationKindName = 'containment' | 'citation' | 'typed';

/**
 * Identifier of a view: `requirements`, `Req-N` (a requirement file), `ADR-NNN`, `decisions`, `PLAN-N`, `plans`,
 * `all` (model.md, section 5).
 */
export type ViewId = string;

/**
 * A node of a view: the data to draw (Requirement 3.1). Type, status and attribute values are identifiers of the
 * format description.
 */
export interface ViewNode {
  /** Identifier of the element: it is also the node's key in the layout. */
  id: string;
  type: string;
  /** The element is a part of its container (ADR-012 D2): a smaller node. */
  part?: boolean;
  /** What the node shows at the top to recognise and cite the element (Requirement 3.1). */
  header: string;
  title: string;
  /** Start of the text, for parts without a title. */
  summary?: string;
  /** The effective status, with the format's rules already applied (a superseded ADR is superseded). */
  status?: string;
  /** The recognised values of the description's attributes, by attribute. */
  values?: Record<string, string>;
  /** Progress, for a change whose format has it. */
  progress?: Progress;
  /** For a container of parts: the number of its parts, zero included. */
  parts?: number;
  /** Element of another document (Requirement 4). */
  external: boolean;
  /** The view of the document holding the element: it opens when the external node is selected. */
  view: ViewId;
  /** Excluded by an element filter (type, status, attributes): the client hides or dims it. */
  filteredOut?: boolean;
}

/** A link: one or more relations of the same type between the same two nodes, or a containment. */
export interface ViewLink {
  /** `source>type>target`, with the identifiers of the two nodes: the link's key in the layout. */
  key: string;
  from: string;
  to: string;
  kind: RelationKindName;
  /**
   * Normalised type, without spaces: a relation type of the description, `citation`, `containment`, or the type of a
   * name the format does not recognise (model.md, section 5).
   */
  type: string;
  /** The written name, for a type the format does not recognise: the author's text (ADR-012 D3). */
  label?: string;
  /** Number of relations represented. */
  count: number;
  /** The headers of the parts without a node in the view, represented by the container's node (e.g. `D2`). */
  parts?: string[];
  /** Descendants of `Req-N` gathered on its node by a `Req-N.*` reference (Requirement 4). */
  descendants?: number;
}

export interface View {
  id: ViewId;
  nodes: ViewNode[];
  links: ViewLink[];
  /**
   * The saved layout of the view (ADR-001). Absent if the view is automatic: the client lays it out with ELK and saves
   * nothing until the user changes it (ADR-007 D2).
   */
  layout?: ViewLayout;
  /**
   * The automatic layout direction chosen by the user (ADR-007 D2). Absent if the view's default applies, which the
   * client decides.
   */
  direction?: LayoutDirection;
  /** The frame the user left the view in (Requirement 5); absent if they never moved it. */
  frame?: ViewFrame;
}

// ---------- Layout (ADR-001; model.md, section 6)

/** Position of a node's top-left corner. */
export interface NodePosition {
  x: number;
  y: number;
}

/** Route of a link: straight segments between the vertices, or horizontal and vertical ones (ADR-001 D2). */
export type LinkRoute = 'straight' | 'orthogonal';

/** Direction of the automatic layout: top to bottom, left to right, bottom to top (ADR-007 D1). */
export type LayoutDirection = 'down' | 'right' | 'up';

/**
 * The frame of a view (ADR-001 D2): the zoom and the diagram point at the top-left corner of the canvas. If the canvas
 * shrinks, for example when the detail panel opens on the right, the top-left part stays.
 */
export interface ViewFrame {
  zoom: number;
  origin: [number, number];
}

/** Side of a node a link is anchored to. */
export type AnchorSide = 'left' | 'right' | 'top' | 'bottom';

/** The saved shape of a link (ADR-001 D2). */
export interface LinkShape {
  /** Without a route, `straight` applies. */
  route?: LinkRoute;
  /** Vertices, as `[x, y]` pairs. */
  points?: [number, number][];
  /**
   * Anchors on source and target: the side (`right`, the middle of the side) or the side followed by the position
   * along it between 0 and 1, from the left or the top (`right 0.35`). Without an anchor the link starts from the
   * border.
   */
  from?: string;
  to?: string;
}

/** The layout of a view: node positions by identifier, link shapes by key. */
export interface ViewLayout {
  nodes: Record<string, NodePosition>;
  links: Record<string, LinkShape>;
}

/**
 * Body of `PUT /api/layout`: saves the layout of a view. With `replace` it replaces all the view's entries, as when an
 * automatic view is fixed (ADR-007 D2); otherwise it adds or updates only the given entries.
 */
export interface LayoutRequest {
  view: ViewId;
  replace?: boolean;
  nodes?: Record<string, NodePosition>;
  links?: Record<string, LinkShape>;
  /** The frame of the view; saving it does not fix the view. */
  frame?: ViewFrame;
}

/**
 * Response of `PUT /api/layout` and of `DELETE /api/layout?view=...[&direction=...]` (back to the automatic layout, in
 * the given direction or the default one): the view's saved layout, `null` if the view is automatic, the chosen
 * direction, `null` if the default applies, and the saved frame, `null` if there is none. Going back to the automatic
 * layout also removes the frame.
 */
export interface LayoutResponse {
  view: ViewId;
  layout: ViewLayout | null;
  direction: LayoutDirection | null;
  frame: ViewFrame | null;
}

/** Response of `POST /api/layout/orphans`: deletes the orphan entries of all views (ADR-001 D4). */
export interface OrphansResponse {
  removed: number;
}

/** Options and filters of a view (Requirements 3 and 11; model.md, section 5), with the format's identifiers. */
export interface ViewOptions {
  /**
   * Overview: the element types it excludes. By default it holds the elements of every type that is not a part; a
   * part follows its container.
   */
  without?: string[];
  /** Shows the citations (default: no). */
  citations?: boolean;
  /** Shows the external nodes (default: yes). */
  external?: boolean;
  /** Shows the incoming relations from external nodes (default: yes). */
  incoming?: boolean;
  /** Only the links of these types; containment always stays. */
  relationTypes?: string[];
  /** Hides the links of these types (client filter: a type it does not know stays visible). */
  hiddenRelationTypes?: string[];
  /**
   * Element filters (Requirement 11): the nodes that do not match them are marked with `filteredOut`. A part counts as
   * its container for type and status.
   */
  types?: string[];
  /** The allowed statuses; `none` is "not given": elements without a recognised status. */
  statuses?: string[];
  /**
   * The allowed values of each filterable attribute (`{ priority: ['high', 'none'] }`); `none` is "not given". An
   * absent attribute does not filter; it applies only to the types that have it.
   */
  attributes?: Record<string, string[]>;
}

/** A result of the text search (Requirement 11). */
export interface SearchResult {
  id: string;
  type: string;
  /** The container, for a part (a decision and its ADR): the file list marks it too. */
  part?: string;
  /** How it is shown: the header, preceded by the container's for a decision (`ADR-004/D2`). */
  header: string;
  title: string;
  /** The document that defines the element, if any. */
  path?: string;
  view: ViewId;
  /** Where the searched text was found. */
  field: 'id' | 'title' | 'text';
  /** The text around what was found, for results in the text. */
  excerpt?: string;
}

// ---------- Warnings and files (Requirements 4 and 14)

// ---------- Documentation formats (Requirement 20; ADR-012)

/** How certain a format is that the project is in its format (ADR-012 D4). */
export type Certainty = 'certain' | 'possible';

/** Identifier of a format (`architecture-centric`, `openspec`), the one in `visualspec.settings`. */
export type FormatId = string;

/** A format the application can read. */
export interface FormatInfo {
  id: FormatId;
  /** The name to show, the same in both languages. */
  name: string;
}

/** The format of the open project (Requirement 20.3; ADR-012 D4). */
export interface ProjectFormat {
  /** The project's format; absent if the project awaits the user's choice (`choose`). */
  id?: FormatId;
  /**
   * Where it comes from: `settings` (chosen by the user, in `visualspec.settings`), `detection` (the only candidate,
   * or the format already in use during a refresh), `default` (no candidate: the first format).
   */
  source?: 'settings' | 'detection' | 'default';
  /** The detection candidates: the certain formats, or, if there are none, the possible ones. */
  candidates: FormatId[];
  /** The formats the application can read, in the order they are offered. */
  available: FormatInfo[];
  /**
   * Detection is ambiguous and there is no saved choice: the project was not read, and the client asks the user which
   * format to use before showing it.
   */
  choose: boolean;
  /**
   * The formats to offer: with `choose`, the candidates; otherwise, for the command that changes the format, the one in
   * use and every format that recognises something in the project. The first is the one in use, if any.
   */
  choices: FormatId[];
}

/**
 * Body of `PUT /api/format`: the format chosen by the user, which the server saves in `visualspec.settings` and
 * rereads the project with. Answers with `ProjectInfo`.
 */
export interface FormatChoiceRequest {
  format: FormatId;
}

/**
 * How a file appears in the list (Requirement 4): a document of the format, which contains elements or concerns them,
 * another markdown document, a diagram.
 */
export type FileEntryKind = 'document' | 'markdown' | 'diagram';

/** The first element with the same identifier: it is the one that counts. */
export interface FirstDefinition {
  path: string;
  line: number;
}

/**
 * The parameters of each warning kind (Requirement 14). The server describes the warning with its kind and parameters,
 * and the client composes the text in the interface language (Requirement 18).
 */
export interface WarningParams {
  /**
   * An element defined twice; without `first`, twice in the same file, and the first counts. `id` is the element's
   * header, if the format has no identifiers to show (the name of an OpenSpec requirement).
   */
  'duplicate-requirement': { id: string; first?: FirstDefinition };
  'duplicate-adr': { id: string; first?: FirstDefinition };
  'duplicate-plan': { id: string; first?: FirstDefinition };
  'duplicate-decision': { id: string };
  /** A numbered list that does not continue the numbering of the decisions after `D{after}`. */
  'discontinuous-list': { after: number };
  /**
   * A reference to an element that does not exist (Requirement 9.3): `target` is the target as it is shown, the
   * identifier or, in a format without identifiers, the written name.
   */
  'unresolved-reference': { target: string };
  'invalid-encoding': Record<string, never>;
  /** The file cannot be read: `reason` is the system error code (e.g. `EACCES`) or its message. */
  'unreadable-file': { reason: string };
  'internal-error': { reason: string };
  /** A line of `visualspec.layout` that cannot be interpreted: it stays in the file (ADR-001 D4). */
  'invalid-layout-line': Record<string, never>;
  /** A second line for the same node or link of a view: the first counts (ADR-001 D2). */
  'duplicate-layout-entry': { view: ViewId; key: string };
  /**
   * The folder cannot be watched: the application goes on without auto refresh (ADR-008 D1). `reason` is the system
   * error code (e.g. `EMFILE`) or its message.
   */
  'watch-failed': { reason: string };
  /**
   * A `visualspec.layout` or `visualspec.settings` file in a folder where it is not looked for: it is not read,
   * because the project uses the one in its folder, `expected` as seen from the opened folder (ADR-001 D1).
   */
  'ignored-file': { expected: string };
  /**
   * The documents folder named by `visualspec.settings` (`folder`) does not exist or is outside the project: the
   * project folder was opened (ADR-012 D4).
   */
  'missing-documents-folder': { folder: string };
  /**
   * The opened folder is a format's documents folder (`folder`, e.g. `spec`): layout and settings live in the opened
   * folder, so it is better to open the project folder that contains it (ADR-001 D1).
   */
  'documents-folder-opened': { folder: string };
  /**
   * `visualspec.settings` is not valid: it is not JSON in the expected form, or it names an unknown format (`format`);
   * the format is detected as if the file did not name one (ADR-012 D4).
   */
  'invalid-settings': { format?: string };
  /**
   * Detection finds formats (`candidates`) other than the one in use (`format`), which stays: saved in the settings
   * (`saved`) or in use from before. The user can choose again (Requirement 20.3).
   */
  'format-mismatch': { format: FormatId; saved: boolean; candidates: FormatId[] };
}

export type WarningKind = keyof WarningParams;

interface WarningBase {
  /** Path of the file, relative to the project folder; empty for warnings about the whole project. */
  path: string;
  /** Line, from 1. */
  line?: number;
  /** Identifier of the element involved, if any. */
  element?: string;
}

/** A generic warning, common to all formats: its text is in the client's dictionary (Requirement 18). */
export type GenericWarning = {
  [K in WarningKind]: WarningBase & { kind: K; params: WarningParams[K]; format?: undefined };
}[WarningKind];

/**
 * A warning of the format itself (ADR-012 D3): its text is in the format description, by kind, with the parameters as
 * `{name}`.
 */
export interface FormatWarning extends WarningBase {
  format: true;
  kind: string;
  params: Record<string, string | number>;
}

/** A reading or resolution warning (Requirement 14): the kind, its parameters and where it is. */
export type Warning = GenericWarning | FormatWarning;

/** An element as an entry of the file list: number (in the identifier), title and status (Requirement 4). */
export interface FileElement {
  id: string;
  type: string;
  header: string;
  title: string;
  status?: string;
  /** Graph view that opens when the entry is selected. */
  view: ViewId;
  /** Line, from 1, where the element starts in the file: the document view starts from there. */
  line: number;
}

/**
 * A folder of the list (Requirement 4; ADR-012 D5) that has a view: its own, if it has elements, or that of the
 * element it is (a capability, a change).
 */
export interface FileFolder {
  /** Path relative to the project folder, with `/`. */
  path: string;
  /** The view that opens when the folder is selected. */
  view: ViewId;
  /** The element the folder is, with header, title and status. */
  element?: FileElement;
  /** The document to open for that element: the one that defines it, or the folder's first if there is none. */
  document?: string;
}

/** A file of the list on the left (Requirement 4). */
export interface FileEntry {
  /** Path relative to the project folder, with `/`. */
  path: string;
  kind: FileEntryKind;
  /** The type of the file's main element, if it is a document of elements: it decides its icon. */
  type?: string;
  /** Title of the document: that of the main element, or the level-1 heading. */
  title?: string;
  /** The file's element (requirement, ADR or plan file), if it was read. */
  element?: FileElement;
  /**
   * The main elements of a document that defines more than one (the ADRs of `decisions.md`, the requirements of
   * `requirements.md`), each selectable like a file.
   */
  entries?: FileElement[];
  /**
   * Graph view of the file, if it has one; otherwise the file has only the document view or the diagram editor. With
   * `document` it is the view of the Graph / Document switch.
   */
  view?: ViewId;
  /**
   * The file opens in the document view: it defines no elements, or only that of the folder it is in (a change's
   * proposal), whose graph opens from the folder (ADR-012 D5).
   */
  document?: true;
  warnings: Warning[];
}

/** Response of `GET /api/files`. */
export interface FilesResponse {
  /** The format folder, relative to the project (`''` is the project itself): the root of the list (ADR-012 D4). */
  root: string;
  /** The folders with a view, in path order (ADR-012 D5); the format folder is the `all` view. */
  folders: FileFolder[];
  files: FileEntry[];
  /** Warnings about the whole project, not a file. */
  warnings: Warning[];
  /**
   * The relation types present in the project, citations excluded, for the relation type filter (Requirement 11):
   * first the known types in the order of format-archcentric.md, section 6.3, then the others. `type` and `label` as
   * in `ViewLink`.
   */
  relationTypes: { type: string; label?: string }[];
  /** Number of orphan entries of `visualspec.layout`, which the dedicated command deletes (ADR-001 D4). */
  layoutOrphans: number;
}

// ---------- Project and folder picker (ADR-002 D2)

/** Response of `GET /api/project`, `POST /api/project` and `DELETE /api/project`. */
export interface ProjectInfo {
  /** Absolute path of the open project's folder; `null` if no project is open. */
  folder: string | null;
  /** Name of the project, to show: the name of the opened folder. */
  name?: string;
  /**
   * The documents folder relative to the project folder, with `/`, when the settings name one (e.g. `docs/specs`);
   * absent otherwise.
   */
  subfolder?: string;
  /** Spec folder, relative to the project: `spec` or `''` (format-archcentric.md, section 1). */
  specRoot?: string;
  /** The project's format (Requirement 20.3). */
  format?: ProjectFormat;
  /**
   * The description of the project's format, in the language asked with `?lang=` (ADR-012 D3); absent if the project
   * awaits the choice of the format.
   */
  description?: FormatDescription;
  /**
   * It is not known where the documents are: the project folder has neither `spec/` nor `openspec/` and no format
   * recognises its files. The client asks for the folder (`PUT /api/documents`) before showing the project
   * (ADR-012 D4).
   */
  chooseDocuments?: boolean;
}

/** Body of `PUT /api/documents`: the documents folder, relative to the project; `.` is the project itself. */
export interface DocumentsChoiceRequest {
  folder: string;
}

/** Response of `GET /api/project/folders?path=...`: the subfolders of a project folder, names only. */
export interface ProjectFolderListing {
  /** The listed folder, relative to the project, with `/`; `''` is the project. */
  path: string;
  /** Names of the non-hidden subfolders, without dependencies, in alphabetical order. */
  folders: string[];
}

/** Body of `POST /api/project`: opens the project in the given folder (Requirement 7). */
export interface OpenProjectRequest {
  folder: string;
}

/** Response of `GET /api/folders?path=...`: the subfolders of a folder, names only (ADR-002 D3). */
export interface FolderListing {
  /** Absolute path of the listed folder. */
  path: string;
  /** The folder that contains it; `null` for the root. */
  parent: string | null;
  /** Names of the non-hidden subfolders, in alphabetical order. */
  folders: string[];
  /** The folder has a `spec/` subfolder: it is probably a project. */
  hasSpec: boolean;
}

/**
 * Error response of the API. `error` is a code the client says in its language (Requirement 18): a `ProjectErrorKind`,
 * a `DiagramConflict` or a system error code (e.g. `EACCES`). Any other text is an English message for a request the
 * client should not have sent, and is not shown.
 */
export interface ErrorResponse {
  error: string;
}

/**
 * Why the server refused a request about the project or its folders: the path is not a folder, cannot be read, is not
 * valid or is outside the project; the format is unknown; no project is open; another opening came after this one.
 */
export type ProjectErrorKind =
  | 'not-a-folder'
  | 'unreadable-folder'
  | 'invalid-folder'
  | 'outside-project'
  | 'invalid-format'
  | 'invalid-path'
  | 'no-project'
  | 'opening-cancelled';

// ---------- Documents and detail (ADR-006 D2; Requirements 4.3 and 10)

/**
 * Response of `GET /api/document?path=...`: the document in HTML for the document view (Requirement 4.3).
 *
 * In the HTML:
 * - a reference (link or identifier in the text) is `<a class="vs-ref" data-ref="ID">`, with the class
 *   `vs-unresolved` if the element does not exist;
 * - a link to another project file is `<a data-path="spec/...">`, and an external link opens in another tab;
 * - the heading or item that opens an element has `data-element="ID"`: the document view gets there from the graph
 *   view;
 * - every diagram block is `<div class="vs-diagram" data-diagram="N">`, holding the Mermaid text in a `<pre>` until
 *   the diagram is drawn in its place;
 * - top-level blocks have `data-line` (the line, from 1); an HTML block written in the document (ADR-006 D6), which
 *   cannot take attributes, is preceded by an empty placeholder `<span class="vs-line" data-line="N">`;
 * - a paragraph that holds a block HTML tag (`<details>`, `<table>`, ...) is a `<div class="vs-paragraph">`.
 */
export interface DocumentResponse {
  path: string;
  html: string;
  diagrams: DiagramBlock[];
}

/** A relation in the detail panel: the other element, the type and where it is written (Requirement 10). */
export interface DetailRelation {
  /** Kind, type and written name, as in `ViewLink`. */
  kind: RelationKindName;
  type: string;
  label?: string;
  /**
   * The other element of the relation: the target for outgoing ones, the source for incoming ones. `header` is as in
   * `SearchResult`.
   */
  element: {
    id: string;
    type: string;
    header: string;
    title: string;
    view: ViewId;
  };
  /** The places in the documents where the relation is written. */
  sources: { path: string; line: number; attribute?: string }[];
  /** The relation comes from `Req-N.*`: the identifier of `Req-N` (format-archcentric.md, section 6.3). */
  subtree?: string;
}

/** An attribute in the detail panel. */
export interface DetailAttribute {
  name: string;
  /** Value as written. */
  value: string;
  /** Value in HTML, with the references marked as in the documents. */
  html: string;
}

/** Response of `GET /api/element?id=...`: the detail of an element (Requirement 10). */
export interface ElementDetail {
  id: string;
  type: string;
  header: string;
  title: string;
  summary?: string;
  status?: string;
  values?: Record<string, string>;
  progress?: Progress;
  date?: string;
  path: string;
  /** Line, from 1, where the element starts. */
  line: number;
  /** The graph view of the document holding the element. */
  view: ViewId;
  /**
   * The container and the contained elements (ADR-012 D2): the container, the autonomous elements it contains directly
   * (`children`) and its parts (`parts`).
   */
  parent?: string;
  children?: string[];
  parts?: string[];
  /** The elements named in `parent`, `children` and `parts`: how they are shown and of which type they are. */
  related?: Record<string, { header: string; type: string }>;
  /** Sections of the element, if the format has them, in document order. */
  sections?: { type: string; title: string; line: number }[];
  attributes: DetailAttribute[];
  /** Text of the element in HTML, without the heading and the attributes; like `DocumentResponse.html`. */
  html: string;
  diagrams: DiagramBlock[];
  /** Outgoing and incoming relations, citations included (Requirement 11). */
  outgoing: DetailRelation[];
  incoming: DetailRelation[];
  /**
   * References written in the element to elements that do not exist (Requirement 9.3): `target` is the target to
   * show, as written.
   */
  unresolved: { target: string; path: string; line: number; attribute?: string }[];
  /**
   * The texts that changes in progress propose for the element (Requirement 22.2: an OpenSpec `MODIFIED`), to show
   * beside the current text.
   */
  proposed?: ProposedText[];
  warnings: Warning[];
}

/** The text a change proposes for an element, in HTML like `ElementDetail.html`, and where it is written. */
export interface ProposedText {
  change: { id: string; header: string; title: string; view: ViewId };
  path: string;
  /** Line, from 1, where the proposed text starts. */
  line: number;
  html: string;
  diagrams: DiagramBlock[];
}

/** Response of `GET /api/search?q=...` (Requirement 11). */
export interface SearchResponse {
  query: string;
  results: SearchResult[];
}

/**
 * `GET /api/view?id=...` returns a `View`. The options (`ViewOptions`) are query parameters:
 * - booleans `citations`, `external`, `incoming` with value `1` or `0`;
 * - lists `without`, `relationTypes`, `hiddenRelationTypes`, `types`, `statuses` with comma-separated values; an empty
 *   list (`types=`) chooses nothing, an absent parameter does not filter;
 * - a list `attribute.<attribute>` for each filtered attribute (`attribute.priority=high,none`).
 */
export type ViewResponse = View;

// ---------- Auto refresh (ADR-008)

/**
 * The `x-visualspec-tab` header with which a tab marks the requests it makes: the notices of the changes it caused
 * carry its identifier, and it ignores them (ADR-008 D3).
 */
export type TabHeader = 'x-visualspec-tab';

/** Address of the notifications WebSocket (ADR-008 D3), with the same Host, Origin and token checks as the API. */
export type EventsPath = '/api/events';

/**
 * A server notice on the WebSocket (ADR-008 D3). It only says what changed: the data are then requested over HTTP.
 * `revision` grows at every change; `source` is the tab that caused it, if a tab did.
 */
export type ServerEvent =
  /** On connection: the current revision, to compare with the last one known after a reconnection. */
  | { type: 'welcome'; revision: number }
  /** A project was opened or closed. */
  | { type: 'opened'; revision: number; source?: string }
  /** Documents of the open project changed: the paths of the touched files, relative to the project. */
  | { type: 'project'; revision: number; paths: string[]; source?: string }
  /** The layout of some views changed; `views` is `null` if any view may have changed (e.g. the file from outside). */
  | { type: 'layout'; revision: number; views: ViewId[] | null; source?: string }
  /**
   * A diagram file (`.mermaid`) changed. A diagram block changes with its document: the `project` message says so.
   */
  | { type: 'diagram'; revision: number; path: string; source?: string };
