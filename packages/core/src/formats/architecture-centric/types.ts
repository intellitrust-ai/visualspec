// The elements and files of the architecture-centric format (format-archcentric.md): the generic model with the
// format's own fields, which only the adapter uses (ADR-015 D4).

import type { DocumentContent, Element, FileClaim, Section } from '../../model/types';

/** The internal type of an element of the format. */
export type AcKind = 'requirement' | 'adr' | 'decision' | 'plan';

/** A file of the format, with the number taken from the name of requirement, ADR and plan files. */
export interface AcClaim extends FileClaim {
  number?: number[];
  /** The top folder holding the file (its area), in lower case (`decisions`, `adr`, ...): it decides the order between duplicates. */
  area?: string;
}

/** A document of the format, with the number of the ADR file: `Dn` there names a decision of that ADR. */
export interface AcDocument extends DocumentContent {
  number?: number[];
  area?: string;
}

export interface RequirementElement extends Element {
  kind: 'requirement';
  number: number[];
}

export type SectionType =
  'context' | 'options' | 'decisions' | 'consequences' | 'addendum' | 'other';

export interface AcSection extends Section {
  type: SectionType;
}

export interface AdrElement extends Element {
  kind: 'adr';
  number: number;
  sections: AcSection[];
  /** Identifiers of the decisions, in document order. */
  decisions: string[];
}

/** A decision: its container (`parent`) is its ADR. */
export interface DecisionElement extends Element {
  kind: 'decision';
  parent: string;
  number: number;
}

export interface PlanElement extends Element {
  kind: 'plan';
  number: number;
}

export type AcElement = RequirementElement | AdrElement | DecisionElement | PlanElement;

/** The element as the format sees it: every element of a project read with this adapter is one. */
export const ac = (e: Element) => e as AcElement;
