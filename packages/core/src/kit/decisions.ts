// The reading kit: the decision forms (format-archcentric.md, section 4.4), shared by the formats that have decisions
// written in a section (the architecture-centric format's ADRs, an OpenSpec change's design).

import type { Token } from 'markdown-it';
import type { Heading, Parsed } from './parse';
import { plainText, titleAfterNumber } from './text';

/** A decision found in a document, before it becomes an element of its format. */
export interface DecisionPart {
  /** Heading that opens the decision, for decisions written as a heading: an attribute block may follow. */
  heading?: Heading;
  number: number;
  /** The letter after the number, in lower case (`D5b`: a decision added between D5 and D6 without renumbering). */
  suffix?: string;
  title: string;
  summary?: string;
  /** First line of the decision's text (from 0): after the heading, if the decision has one. */
  textStart: number;
  /** Line, from 1, where it starts. */
  line: number;
  lineStart: number;
  lineEnd: number;
}

/** The lines of a section: the heading's (from 0) and the one where it ends, excluded. */
export interface SectionLines {
  lineStart: number;
  lineEnd: number;
}

const DECISION_TITLE = /^D(\d+)([a-z]?)(?![\p{L}\d])(.*)$/iu;

/**
 * The number, the letter if any and the title of a decision heading `Dn - Title` or `Dnx - Title`
 * (format-archcentric.md, section 4.4).
 */
export function decisionTitle(
  text: string,
): { number: number; suffix?: string; title: string } | undefined {
  const m = DECISION_TITLE.exec(text.trim());
  if (!m) return undefined;
  const rest = m[3] ?? '';
  if (rest && !/^[\s\p{P}\p{S}]/u.test(rest)) return undefined;
  return {
    number: Number.parseInt(m[1]!, 10),
    ...(m[2] ? { suffix: m[2].toLowerCase() } : {}),
    title: titleAfterNumber(rest),
  };
}

/** The identifier of a decision in its container: `D5`, `D5b`. */
export const decisionLabel = (d: { number: number; suffix?: string }) =>
  `D${d.number}${d.suffix ?? ''}`;

/** The decision opened by a heading, up to line `end`. */
export const headingDecision = (
  h: Heading,
  number: number,
  title: string,
  end: number,
  suffix?: string,
): DecisionPart => ({
  heading: h,
  number,
  ...(suffix ? { suffix } : {}),
  title,
  textStart: h.line + 1,
  line: h.line + 1,
  lineStart: h.line,
  lineEnd: end,
});

/**
 * The decisions in the body of a section: the items of the numbered lists, or the free text as a single decision. An
 * interrupted list (for example by a code block) continues only if it resumes the numbering; one that does not holds
 * no decisions, and `gap` receives the number after which it breaks and the line (from 1) of the new list
 * (format-archcentric.md, section 4.4). Items have the written number (`written`, as in an ADR), or the one they are
 * shown with, counted from the first (`shown`: `1.` on every item gives 1, 2, 3; ADR-014 D2).
 */
export function bodyDecisions(
  p: Parsed,
  s: SectionLines,
  gap: (after: number, line: number) => void,
  numbering: 'written' | 'shown' = 'written',
): DecisionPart[] {
  const inSection = (t: Token) =>
    t.level === 0 && !!t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd;
  const parts: DecisionPart[] = [];
  let lists = 0;
  for (let i = 0; i < p.tokens.length; i++) {
    const open = p.tokens[i]!;
    if (open.type !== 'ordered_list_open' || !inSection(open)) continue;
    const items = listItems(p, i, numbering);
    lists++;
    const last = parts[parts.length - 1];
    if (last && items[0]?.number !== last.number + 1) {
      gap(last.number, open.map![0] + 1);
      continue;
    }
    parts.push(...items);
  }
  if (lists > 0) return parts;

  const content = p.tokens.filter((t) => inSection(t) && t.type !== 'heading_open');
  if (content.length === 0) return [];
  const first = p.tokens.find(
    (t) => t.type === 'inline' && t.map && t.map[0] > s.lineStart && t.map[0] < s.lineEnd,
  );
  return [
    {
      number: 1,
      title: '',
      summary: summary(first),
      textStart: s.lineStart + 1,
      line: s.lineStart + 1,
      lineStart: s.lineStart,
      lineEnd: s.lineEnd,
    },
  ];
}

/** Top-level items of the numbered list that opens at token `start`, with the written or the shown number. */
function listItems(p: Parsed, start: number, numbering: 'written' | 'shown'): DecisionPart[] {
  const parts: DecisionPart[] = [];
  const first = Number(p.tokens[start]!.attrGet('start') ?? 1);
  for (let i = start + 1; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type === 'ordered_list_close' && t.level === 0) break;
    if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
    const written = numbering === 'written' ? Number.parseInt(t.info, 10) : NaN;
    const n = Number.isNaN(written) ? first + parts.length : written;
    const inline = p.tokens.slice(i, i + 4).find((x) => x.type === 'inline');
    parts.push({
      number: n,
      title: '',
      summary: summary(inline),
      textStart: t.map[0],
      line: t.map[0] + 1,
      lineStart: t.map[0],
      lineEnd: t.map[1],
    });
  }
  return parts;
}

/** The start of the text of a decision without a heading, at most 160 characters. */
export function summary(inline: Token | undefined): string | undefined {
  const t = plainText(inline);
  if (!t) return undefined;
  return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t;
}
