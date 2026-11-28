// Gli elementi e i file del formato architecture-centric (format-archcentric.md): il modello generico con i campi propri del
// formato, che solo l'adattatore usa (ADR-015 D4).

import type { DocumentContent, Element, FileClaim, Section } from '../../model/types';

/** Il tipo interno di un elemento del formato. */
export type AcKind = 'requirement' | 'adr' | 'decision' | 'plan';

/** Un file del formato, con il numero preso dal nome dei file di requisito, di ADR e di piano. */
export interface AcClaim extends FileClaim {
  number?: number[];
  /** La cartella in cima che contiene il file (la sua area), in minuscolo (`decisions`, `adr`, ...): decide l'ordine tra i duplicati. */
  area?: string;
}

/** Un documento del formato, con il numero del file di ADR: `Dn` vi indica una decisione di quell'ADR. */
export interface AcDocument extends DocumentContent {
  number?: number[];
  area?: string;
}

export interface RequirementElement extends Element {
  kind: 'requirement';
  number: number[];
}

export type SectionType =
  'contesto' | 'opzioni' | 'decisioni' | 'conseguenze' | 'addendum' | 'altra';

export interface AcSection extends Section {
  type: SectionType;
}

export interface AdrElement extends Element {
  kind: 'adr';
  number: number;
  sections: AcSection[];
  /** Identificatori delle decisioni, nell'ordine del documento. */
  decisions: string[];
}

/** Una decisione: il suo contenitore (`parent`) è il suo ADR. */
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

/** L'elemento come lo vede il formato: ogni elemento di un progetto letto con questo adattatore lo è. */
export const ac = (e: Element) => e as AcElement;
