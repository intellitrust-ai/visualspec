// The reading kit (ADR-015 D3): the structure of a markdown document, shared by all formats.

import type { Token } from 'markdown-it';
import { createMarkdown, normalizeText } from '../markdown';
import { plainText } from './text';

const md = createMarkdown();

export interface Heading {
  /** Effective level, after any corrections (an extra level-1 heading counts as level 2). */
  level: number;
  /** Line from 0. */
  line: number;
  /** Index of the `heading_open` token. */
  index: number;
  text: string;
}

export interface Parsed {
  tokens: Token[];
  lines: string[];
  /** Headings of the document, except those inside lists, quotes and code. */
  headings: Heading[];
  lineCount: number;
}

/** `env` passes markdown-it the reading state, such as the HTML tags open before an excerpt (`HTML_ENV`). */
export function parseDocument(text: string, env: Record<string, unknown> = {}): Parsed {
  const normalized = normalizeText(text);
  const tokens = md.parse(normalized, env);
  const lines = normalized.split('\n');
  // The `inline` tokens of table cells have no source lines: they take the table row's.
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

/** Text of lines `[from, to)` (from 0). */
export const linesText = (p: Parsed, from: number, to: number) =>
  p.lines.slice(from, to).join('\n').trim();

/** Line (from 0) where the element opened by `headings[i]` ends: the next heading of equal or higher level. */
export function endOf(p: Parsed, headings: Heading[], i: number): number {
  const h = headings[i]!;
  for (let k = i + 1; k < headings.length; k++) {
    if (headings[k]!.level <= h.level) return headings[k]!.line;
  }
  return p.lineCount;
}
