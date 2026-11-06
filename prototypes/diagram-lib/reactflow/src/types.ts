export interface Decision { id: string; n: number; title: string }
export interface Element {
  id: string; kind: 'requirement' | 'adr'; number: string; title: string;
  attrs: Record<string, string>; decisions?: Decision[]; parent?: string;
}
export interface Relation { key: string; from: string; to: string; type: string }
export interface Graph { elements: Element[]; relations: Relation[] }

export type Route = 'straight' | 'orthogonal';
export interface EdgeLayout { route: Route; points: [number, number][]; from: string; to: string }
export interface Layout { nodes: Record<string, { x: number; y: number }>; edges: Record<string, EdgeLayout> }

// dimensioni fisse: le usa ELK e le rispetta il CSS
export const REQ_W = 220, REQ_H = 62, ADR_W = 280, ADR_HEAD = 48, ROW_H = 22;
export const adrHeight = (e: Element) => ADR_HEAD + ROW_H * (e.decisions?.length ?? 0) + 8;
