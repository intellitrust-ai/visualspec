// The reading kit: the text of an inline token and the references it holds. How to recognise an identifier or a link
// target is up to the format (`LineScanner`); the rest is shared.

import type { Token } from 'markdown-it';
import { isLineBreakTag } from '../html';
import type { RawReference } from '../model/types';

/** An identifier found in a text, with its position: also used to mark it in the HTML (ADR-006 D1). */
export interface IdentifierMatch {
  index: number;
  length: number;
  target: string;
  /** The reference covers the element and those it contains (`Req-N.*`, format-archcentric.md, section 6.3). */
  subtree: boolean;
}

/**
 * How a format recognises references at a point of a document (ADR-015 D4): the identifiers in a plain text and the
 * target of a link. Reading and the document view's HTML use the same.
 */
export interface LineScanner {
  identifiers(text: string): IdentifierMatch[];
  link(href: string): string | undefined;
}

/**
 * A continuous run of text of an inline token, as the identifier search reads it. The text continues across line
 * breaks and formatting (emphasis, bold): so `ADR-004` at the end of a line followed by `D3` at the start of the
 * next, or `ADR-004 **D3**`, is a single reference. Inline code, images and links break it.
 */
export interface TextRun {
  text: string;
  /** The inline's children that make up the run, in order, with their position and length in the text. */
  pieces: { child: number; at: number; length: number }[];
  /** Line (from 1) of the text positions: each entry applies from position `at` on. */
  breaks: { at: number; line: number }[];
}

/** A child's contribution to the run's text: `undefined` if the child breaks the run. */
function contribution(c: Token): string | undefined {
  if (c.type === 'text') return c.content;
  if (c.type === 'softbreak' || c.type === 'hardbreak') return ' ';
  // A `<br>` separates words like a line break; the other allowed HTML tags are formatting (ADR-006 D6).
  if (c.type === 'html_inline') return isLineBreakTag(c.content) ? ' ' : '';
  // In `Req-1.*, Req-2.*` markdown-it reads the two `*` as emphasis: the character goes back into the text, so the
  // subtree is recognised as written (format-archcentric.md, section 6.3).
  if ((c.type === 'em_open' || c.type === 'em_close') && c.markup === '*') return '*';
  if (
    c.type === 'code_inline' ||
    c.type === 'image' ||
    c.type === 'link_open' ||
    c.type === 'link_close'
  ) {
    return undefined;
  }
  return ''; // other formatting: it does not break the text
}

/**
 * The text runs and links of an inline token. It is the only reading of inline text: both reference reading and
 * HTML rendering use it, so the document shows as a reference what reading recorded (ADR-006 D1). Link text is not
 * interpreted (format-archcentric.md, section 6.1).
 */
export function inlineRuns(inline: Token): {
  runs: TextRun[];
  links: { child: number; line: number }[];
} {
  const runs: TextRun[] = [];
  const links: { child: number; line: number }[] = [];
  let line = (inline.map?.[0] ?? 0) + 1;
  let run: TextRun = { text: '', pieces: [], breaks: [{ at: 0, line }] };
  let inLink = 0;
  const flush = () => {
    if (run.pieces.length) runs.push(run);
    run = { text: '', pieces: [], breaks: [{ at: 0, line }] };
  };
  (inline.children ?? []).forEach((c, child) => {
    const isBreak = c.type === 'softbreak' || c.type === 'hardbreak';
    // An HTML tag or comment can span lines (`<!-- note⏎more -->`): the lines it takes count.
    const htmlLines = c.type === 'html_inline' ? c.content.split('\n').length - 1 : 0;
    if (inLink) {
      line += htmlLines;
      if (isBreak) line++;
      else if (c.type === 'link_open') inLink++;
      else if (c.type === 'link_close' && --inLink === 0) flush();
      return;
    }
    const text = contribution(c);
    if (text === undefined) {
      flush();
      if (c.type === 'link_open') {
        links.push({ child, line });
        inLink++;
      }
      return;
    }
    run.pieces.push({ child, at: run.text.length, length: text.length });
    run.text += text;
    if (isBreak || htmlLines) {
      line += isBreak ? 1 : htmlLines;
      run.breaks.push({ at: run.text.length, line });
    }
  });
  flush();
  return { runs, links };
}

/**
 * References in an inline token: links (only the target) and identifiers in the texts. Inline code and link text are
 * not interpreted (format-archcentric.md, sections 2.1 and 6.1).
 */
export function inlineReferences(inline: Token, scan: LineScanner): RawReference[] {
  const children = inline.children ?? [];
  const { runs, links } = inlineRuns(inline);
  const refs: { child: number; ref: RawReference }[] = [];
  for (const l of links) {
    const href = String(children[l.child]!.attrGet('href') ?? '');
    const target = scan.link(href);
    const ref: RawReference = { form: 'link', target: '', subtree: false, line: l.line };
    if (target) refs.push({ child: l.child, ref: { ...ref, target } });
  }
  for (const r of runs) {
    const lineOf = (i: number) => r.breaks.filter((x) => x.at <= i).pop()!.line;
    for (const m of scan.identifiers(r.text)) {
      const ref: RawReference = {
        form: 'text',
        target: m.target,
        subtree: m.subtree,
        line: lineOf(m.index),
      };
      refs.push({ child: r.pieces[0]!.child, ref });
    }
  }
  // In text order: links and runs alternate.
  return refs.sort((a, b) => a.child - b.child).map((r) => r.ref);
}
