// The interface of a format adapter (ADR-015 D2, D4): what the generic pipeline asks of a format. Every method is a
// pure function; an adapter is an object that implements it, without inheritance.

import type { Certainty, FormatDescription, FormatId, Language } from '@visualspec/protocol';
import type { LineScanner } from '../kit/inline';
import type { Parsed } from '../kit/parse';
import type {
  DocumentContent,
  Element,
  FileClaim,
  ProjectContent,
  Relation,
  RelationKind,
  Warning,
} from '../model/types';

export type { Certainty, FormatId };

/**
 * What an adapter looks at to detect its format (ADR-012 D4): the paths of the files in its folder, relative to it,
 * and the structure of the few files it needs to read.
 */
export interface DetectInput {
  /** The format folder (`root`), relative to the project: `''` if the documents are in the project itself. */
  root: string;
  /** The paths of the files in the format folder, relative to it. */
  paths: readonly string[];
  /** The structure of a file in its folder (path relative to it); `undefined` if it is not a text that was read. */
  parse(relative: string): Parsed | undefined;
}

/** The result of `link`: the format's elements without duplicates, with the bonds between documents, and the warnings. */
export interface FormatContent {
  elements: Map<string, Element>;
  warnings: Warning[];
}

/** Reference recognition in a document, line by line (from 0). */
export interface ReferenceScanner {
  at(line: number): LineScanner;
}

/** The relation written in an attribute, and whether references to a subtree (`Req-N.*`) expand there. */
export interface AttributeRelation {
  kind: RelationKind;
  subtrees: boolean;
}

/** The format's own resolution rules, applied to the relations already resolved. */
export interface FormatResolution {
  /** The effective statuses the format's rules give some elements (a superseded ADR: model.md, section 3). */
  statuses: Map<string, string>;
}

export interface FormatAdapter {
  id: FormatId;
  /** The name to show, the same in both languages. */
  name: string;
  /**
   * The folder of its documents, relative to the project (`''` is the project), given the spec folder and the folders
   * the project has at its top (`has`).
   */
  root(specRoot: string, has: (folder: string) => boolean): string;
  /**
   * The format description in the requested language (ADR-012 D3): types with their content and look, relation types,
   * statuses, attributes, texts of the format's warnings. It does not depend on the project.
   */
  describe(language: Language): FormatDescription;
  /** How certain it is that the project is in its format (ADR-012 D4); `undefined` if it is not. */
  detect(input: DetectInput): Certainty | undefined;
  /**
   * Is the file its own? `relative` is the path relative to its folder. Returns the document kind and the data needed
   * to read it; `undefined` if the file is just any markdown document.
   */
  claim(relative: string): Omit<FileClaim, 'path' | 'format'> | undefined;
  /**
   * Reads a document: pure, it produces elements and raw references (ADR-006 D3). It adds warnings to `warnings`,
   * which belongs to the pipeline: if reading stops on an unexpected error, those already found stay.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /**
   * Checks and bonds between the documents it claimed: duplicates, containers, the folder that is an element
   * (`folder`), missing-element warnings.
   */
  link(documents: readonly DocumentContent[]): FormatContent;
  /** How references are recognised in a read document of the project (ADR-006 D1). */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /** The element identifiers in a searched text, also written in free form (`adr 4`). */
  identifiers(text: string): string[];
  /** The relation written in attribute `attribute` of element `element`. */
  relation(attribute: string, element: Element): AttributeRelation;
  /** The format's own resolution rules. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
}
