// Il kit di lettura (ADR-015 D3): la struttura di un documento markdown, comune a tutti i formati.

import type { Token } from 'markdown-it';
import { createMarkdown, normalizeText } from '../markdown';
import { plainText } from './text';

const md = createMarkdown();

export interface Heading {
  /** Livello effettivo, dopo eventuali correzioni (un titolo di livello 1 in più conta come livello 2). */
  level: number;
  /** Riga da 0. */
  line: number;
  /** Indice del token `heading_open`. */
  index: number;
  text: string;
}

export interface Parsed {
  tokens: Token[];
  lines: string[];
  /** Titoli del documento, esclusi quelli dentro elenchi, citazioni e codice. */
  headings: Heading[];
  lineCount: number;
}

/** `env` passa a markdown-it lo stato della lettura, come i tag HTML aperti prima di un estratto (`HTML_ENV`). */
export function parseDocument(text: string, env: Record<string, unknown> = {}): Parsed {
  const normalized = normalizeText(text);
  const tokens = md.parse(normalized, env);
  const lines = normalized.split('\n');
  // Gli `inline` delle celle di tabella non hanno righe di origine: prendono quella della riga della tabella.
  let rowMap: [number, number] | null = null;
  for (const t of tokens) {
    if (t.type === 'tr_open') rowMap = t.map;
    else if (t.type === 'inline' && !t.map && rowMap) t.map = [rowMap[0], rowMap[1]];
  }
  const headings: Heading[] = [];
  tokens.forEach((t, index) => {
    if (t.type !== 'heading_open' || t.level !== 0 || !t.map) return;
    headings.push({
      level: Number(t.tag.slice(1)),
      line: t.map[0],
      index,
      text: plainText(tokens[index + 1]),
    });
  });
  return { tokens, lines, headings, lineCount: lines.length };
}

/** Testo delle righe `[from, to)` (da 0). */
export const linesText = (p: Parsed, from: number, to: number) =>
  p.lines.slice(from, to).join('\n').trim();

/** Riga (da 0) in cui finisce l'elemento aperto da `headings[i]`: il titolo successivo di livello pari o superiore. */
export function endOf(p: Parsed, headings: Heading[], i: number): number {
  const h = headings[i]!;
  for (let k = i + 1; k < headings.length; k++) {
    if (headings[k]!.level <= h.level) return headings[k]!.line;
  }
  return p.lineCount;
}
