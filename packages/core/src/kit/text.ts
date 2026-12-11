// The reading kit: plain text of headings and values, shared by all formats.

import type { Token } from 'markdown-it';
import { isLineBreakTag, withoutTags } from '../html';

/** Plain text of an inline token: text and code, without formatting. */
export function plainText(inline: Token | undefined): string {
  if (!inline?.children) return inline?.content ?? '';
  let out = '';
  for (const c of inline.children) {
    if (c.type === 'text' || c.type === 'code_inline') out += c.content;
    else if (c.type === 'softbreak' || c.type === 'hardbreak') out += ' ';
    else if (c.type === 'html_inline' && isLineBreakTag(c.content)) out += ' ';
  }
  return out.replace(/\s+/g, ' ').trim();
}

const LEADING_MARKERS = /^[\s\p{Extended_Pictographic}️‍]+/u;
const SEPARATOR = /^[^\p{L}\p{N}]*?[-–—.:]/u;

/**
 * The title that follows the number in an element heading: removes emoji and markers, the separator
 * (format-archcentric.md, section 2.3) and a trailing full stop.
 */
export function titleAfterNumber(rest: string): string {
  let t = rest;
  const sep = SEPARATOR.exec(t);
  if (sep) t = t.slice(sep[0].length);
  t = t.replace(LEADING_MARKERS, '').trim();
  return t.replace(/\.$/, '').trim();
}

/** A heading with a number: the number and the title that follows it. */
export interface NumberedTitle {
  number: string;
  title: string;
}

/**
 * The number and title of a numbered element heading, with the expression `re` capturing the number and the rest of
 * the heading. After the number a separator, a space or nothing is needed: `D1x` is not a decision heading.
 */
export function numberedTitle(re: RegExp, text: string): NumberedTitle | undefined {
  const m = re.exec(text.trim());
  if (!m) return undefined;
  const rest = m[2] ?? '';
  if (rest && !/^[\s\p{P}\p{S}]/u.test(rest)) return undefined;
  return { number: m[1]!, title: titleAfterNumber(rest) };
}

/** Text of a value without markdown formatting and without the allowed HTML tags (ADR-006 D6). */
export const plainValue = (v: string) => withoutTags(v).replace(/[*_`]/g, '').trim();
