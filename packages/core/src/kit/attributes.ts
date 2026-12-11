// The reading kit: an element's attribute block and the citations in its text (format-archcentric.md, sections 2.2
// and 6.2). Which texts are references is decided by the format, with its `LineScanner`.

import { readTag } from '../html';
import type { Attribute, RawReference } from '../model/types';
import { inlineReferences, type LineScanner } from './inline';
import type { Heading, Parsed } from './parse';

const ATTRIBUTE = /^\s{0,3}[-*+]\s+\*\*([^*]+?)\*\*\s*(.*)$/;

export interface AttributeBlock {
  attributes: Attribute[];
  /** Lines (from 0) taken by the attributes: their references are relation attributes, not citations. */
  lines: Set<number>;
}

/**
 * The attribute block right after the heading that opens the element (format-archcentric.md, section 2.2). Each
 * attribute is an item `- **Name:** value`; lines indented by at least two spaces continue it. The block ends at the
 * first line that is neither an attribute nor a continuation.
 */
export function attributeBlock(p: Parsed, heading: Heading, scan: LineScanner): AttributeBlock {
  const block: AttributeBlock = { attributes: [], lines: new Set() };
  if (heading.index < 0) return block; // element without a heading
  const list = p.tokens[heading.index + 3];
  if (list?.type !== 'bullet_list_open' || list.level !== 0) return block;

  for (let i = heading.index + 4; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type === 'bullet_list_close' && t.level === 0) break;
    if (t.type !== 'list_item_open' || t.level !== 1 || !t.map) continue;
    const [start, end] = t.map;
    const m = ATTRIBUTE.exec(p.lines[start] ?? '');
    if (!m) break;
    // Only `**Name:** value` (format-archcentric.md, section 2.2): `**Name**: text` is a labelled list, not an attribute.
    if (!m[1]!.trim().endsWith(':')) break;
    const name = m[1]!.trim().slice(0, -1).trim();
    let value = m[2]!;
    const attrLines = [start];
    let ended = false;
    for (let k = start + 1; k < end; k++) {
      const l = p.lines[k] ?? '';
      if (/^\s{2,}\S/.test(l)) {
        // A nested list item continues the value: its text counts, not the marker.
        value += ' ' + l.trim().replace(/^[-*+]\s+/, '');
        attrLines.push(k);
      } else {
        ended = l.trim() !== ''; // a non-indented line closes the block
        break;
      }
    }
    attrLines.forEach((l) => block.lines.add(l));
    // The references of all the item's texts, nested items included, on the attribute's lines.
    const lineSet = new Set(attrLines.map((l) => l + 1));
    const references: RawReference[] = [];
    for (let j = i + 1; j < p.tokens.length; j++) {
      const x = p.tokens[j]!;
      if (x.type === 'list_item_close' && x.level === t.level) break;
      if (x.type === 'inline') {
        references.push(...inlineReferences(x, scan).filter((r) => lineSet.has(r.line)));
        // HTML comments are not visible (ADR-006 D6): they are not part of the value.
        for (const c of x.children ?? []) {
          if (c.type === 'html_inline' && readTag(c.content)?.kind === 'comment') {
            value = withoutText(value, c.content);
          }
        }
      }
    }
    block.attributes.push({ name, value: value.trim(), line: start + 1, references });
    if (ended) break;
  }
  return block;
}

/** `text` without the first occurrence of `part`; line breaks and indentation in `part` count as any spaces. */
function withoutText(text: string, part: string): string {
  const pattern = part
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return text.replace(new RegExp(pattern), '');
}

/**
 * Citations written between lines `[from, to)` (from 0): the references of all the texts, except headings and the
 * lines in `skip` (attributes). `Req-N.*` references in the text count as citations of `Req-N` alone.
 */
export function citations(
  p: Parsed,
  from: number,
  to: number,
  scan: LineScanner,
  skip: Set<number> = new Set(),
): RawReference[] {
  const refs: RawReference[] = [];
  for (let i = 0; i < p.tokens.length; i++) {
    const t = p.tokens[i]!;
    if (t.type !== 'inline' || !t.map || t.map[0] < from || t.map[0] >= to) continue;
    if (p.tokens[i - 1]?.type === 'heading_open') continue;
    for (const r of inlineReferences(t, scan)) {
      if (!skip.has(r.line - 1)) refs.push({ ...r, subtree: false });
    }
  }
  return refs;
}
